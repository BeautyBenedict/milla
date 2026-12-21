import express from "express";
import path from "node:path";
import { paymentMiddleware } from "@x402/express";
import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { need, NETWORK, PORT, EXPLORER_TX } from "../shared/env.js";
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

const accepts = (price: string) => ({
  scheme: "exact", price, network: NETWORK, payTo: SELLER,
});

const app = express();
app.use(
  paymentMiddleware(
    {
      "GET /markdown": {
        accepts: accepts(PRICES["/markdown"]),
        description: "Fetch a public web page and return clean markdown",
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

// Free routes: dashboard and its data
app.get("/api/payments", (_req, res) => {
  res.json({ explorer: EXPLORER_TX, seller: SELLER, payments: readPayments() });
});
app.use(express.static(path.resolve(process.cwd(), "dashboard")));

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal error" });
});

app.listen(PORT, () => {
  console.log(`Milla server on http://localhost:${PORT}  network=${NETWORK}`);
  console.log(`Seller: ${SELLER}`);
  console.log(`Dashboard: http://localhost:${PORT}/`);
});
