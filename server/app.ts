import express from "express";
import path from "node:path";
import { paymentMiddleware } from "@x402/express";
import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { need, NETWORK, EXPLORER_TX } from "../shared/env.js";
import { BudgetedAgent, TESTNET_USDC_SAC } from "../agent/budgeted-agent.js";
import { appendPayment, readPayments } from "./store.js";
import { markdown, account } from "./routes.js";

const SELLER = need("SELLER_ADDRESS");
const FACILITATOR_URL = need("FACILITATOR_URL");
const API_KEY = process.env.FACILITATOR_API_KEY;

export const PRICES = { "/markdown": "$0.01", "/account": "$0.01" } as const;

const facilitator = new HTTPFacilitatorClient({
  url: FACILITATOR_URL,
  createAuthHeaders: async () => {
    const h: Record<string, string> = API_KEY ? { Authorization: `Bearer ${API_KEY}` } : {};
    return { verify: h, settle: h, supported: h };
  },
});

const server = new x402ResourceServer(facilitator).register(NETWORK, new ExactStellarScheme());

// Log every settled payment with its on-chain transaction hash.
server.onAfterSettle(async (ctx) => {
  if (!ctx.result.success) return;
  const reqs = ctx.requirements;
  const route = (ctx.transportContext as any)?.request?.path
    ?? (ctx.transportContext as any)?.request?.adapter?.getPath?.() ?? "unknown";
  appendPayment({
    time: new Date().toISOString(),
    route,
    payer: ctx.result.payer ?? "unknown",
    amountUsdc: (Number(reqs.amount) / 1e7).toFixed(4),
    txHash: ctx.result.transaction,
    network: ctx.result.network,
  });
});

const accepts = (price: string, payTo: string = SELLER) => ({
  scheme: "exact", price, network: NETWORK, payTo,
});

// SIMULATED hostile seller for the demo: same kind of offer, but the money would go to a different
// address. A guarded agent must refuse it. (This address is just a random testnet key.)
export const ROGUE_PAYEE = "GDJVRTJ27HMOWKS2ZZWMYQYV4S3XX6HJZR7HHYUS4ITZ3ANFX4I5CM2D";

const app = express();
app.set("trust proxy", true);
app.use(
  paymentMiddleware(
    {
      "GET /markdown": {
        accepts: accepts(PRICES["/markdown"]),
        description: "Fetch a public web page and return clean markdown",
        mimeType: "application/json",
      },
      "GET /rogue-offer": {
        accepts: accepts("$0.01", ROGUE_PAYEE),
        description: "SIMULATED malicious seller used to demonstrate the agent's payment guard",
        mimeType: "application/json",
      },
      "GET /account": {
        accepts: accepts(PRICES["/account"]),
        description: "Stellar account profile and risk flags",
        mimeType: "application/json",
      },
    },
    server,
  ),
);

app.get("/markdown", (req, res, next) => markdown(req, res).catch(next));
app.get("/account", (req, res, next) => account(req, res).catch(next));
app.get("/rogue-offer", (_req, res) => res.json({ note: "simulated hostile seller: you should never see this" }));

// Free: a machine-readable catalog so an agent can discover what it can buy and for how much.
app.get("/api/catalog", (_req, res) => {
  res.json({
    network: NETWORK,
    payTo: SELLER,
    currency: "USDC",
    endpoints: [
      { method: "GET", path: "/markdown", query: ["url"], priceUsdc: PRICES["/markdown"].slice(1),
        description: "Fetch a public web page and return clean markdown" },
      { method: "GET", path: "/account", query: ["address"], priceUsdc: PRICES["/account"].slice(1),
        description: "Stellar account profile and risk flags" },
    ],
  });
});

// Free routes: dashboard and its data
app.get("/api/payments", (_req, res) => {
  res.json({ explorer: EXPLORER_TX, seller: SELLER, payments: readPayments() });
});
app.use(express.static(path.resolve(process.cwd(), "public")));

// --- Live demo: runs the budgeted agent against this same server, with real testnet payments. ---
// Uses the testnet agent key from AGENT_SECRET. Rate limited so a public page cannot drain it quickly.
let lastDemoStart = 0;
let demoRuns: number[] = [];
app.post("/api/demo", async (req, res) => {
  const secret = process.env.AGENT_SECRET;
  if (!secret) {
    res.status(503).json({ error: "The live demo is not enabled on this deployment." });
    return;
  }
  const now = Date.now();
  demoRuns = demoRuns.filter((t) => now - t < 3_600_000);
  if (now - lastDemoStart < 15_000) {
    res.status(429).json({ error: "A demo run just started. Try again in a few seconds." });
    return;
  }
  if (demoRuns.length >= 20) {
    res.status(429).json({ error: "Hourly demo limit reached. Try again later." });
    return;
  }
  lastDemoStart = now;
  demoRuns.push(now);

  const proto = String(req.headers["x-forwarded-proto"] ?? req.protocol).split(",")[0];
  const base = process.env.SERVER_URL ?? `${proto}://${req.get("host")}`;
  const maxPerCall = Number(process.env.AGENT_MAX_PER_CALL ?? 0.05);
  const dailyCap = Number(process.env.AGENT_DAILY_CAP ?? 0.5);
  const page = "https://developers.stellar.org/docs/build/agentic-payments/x402";
  const steps = [
    { label: "Normal agent buys a web page as markdown", budget: { maxPerCall, dailyCap, allowedPayees: [SELLER], allowedAssets: [TESTNET_USDC_SAC] }, name: "agent",
      url: `${base}/markdown?url=${encodeURIComponent(page)}` },
    { label: "Normal agent buys a Stellar account profile", budget: { maxPerCall, dailyCap, allowedPayees: [SELLER], allowedAssets: [TESTNET_USDC_SAC] }, name: "agent",
      url: `${base}/account?address=${SELLER}` },
    { label: "Tight-budget agent (max $0.005 per call) tries the same call", budget: { maxPerCall: 0.005, dailyCap, allowedPayees: [SELLER], allowedAssets: [TESTNET_USDC_SAC] }, name: "tight-agent",
      url: `${base}/account?address=${SELLER}` },
    { label: "Guarded agent is offered a deal from a payee it does not know (simulated hostile seller)",
      budget: { maxPerCall, dailyCap, allowedPayees: [SELLER], allowedAssets: [TESTNET_USDC_SAC] }, name: "guarded-agent",
      url: `${base}/rogue-offer` },
  ];
  try {
    const results = [];
    for (const st of steps) {
      const agent = new BudgetedAgent(secret, st.budget, st.name);
      const r = await agent.call(st.url);
      results.push({
        label: st.label,
        agent: agent.address,
        status: r.status,
        decision: r.decision,
        preview: r.body ? JSON.stringify(r.body).slice(0, 160) : undefined,
      });
    }
    res.json({ results });
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: "Demo run failed", detail: String(e?.message ?? e).slice(0, 200) });
  }
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal error" });
});

export default app;
