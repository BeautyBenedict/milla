import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { NETWORK, EXPLORER_TX } from "../shared/env.js";

export interface Budget {
  maxPerCall: number; // USDC
  dailyCap: number;   // USDC
  /** Only pay these payee addresses. Anything else is blocked before signing. */
  allowedPayees?: string[];
  /** Only pay in these token contracts. Anything else is blocked before signing. */
  allowedAssets?: string[];
}

/** Circle's testnet USDC as a Stellar Asset Contract (what x402 on testnet asks for). */
export const TESTNET_USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

export interface Decision {
  time: string;
  url: string;
  decision: "paid" | "skipped" | "blocked" | "free" | "error";
  reason: string;
  amountUsdc?: number;
  txHash?: string;
  explorer?: string;
}

const LEDGER = process.env.VERCEL
  ? path.join(os.tmpdir(), "milla-agent-ledger.json")
  : path.resolve(process.cwd(), "data", "agent-ledger.json");
const USDC_DECIMALS = 1e7; // Stellar USDC (SAC) uses 7 decimals

function today() { return new Date().toISOString().slice(0, 10); }
function readSpent(): number {
  try {
    const j = JSON.parse(fs.readFileSync(LEDGER, "utf8"));
    return j.date === today() ? Number(j.spent) : 0;
  } catch { return 0; }
}
function writeSpent(spent: number) {
  fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
  fs.writeFileSync(LEDGER, JSON.stringify({ date: today(), spent }, null, 2));
}

export class BudgetedAgent {
  readonly address: string;
  readonly decisions: Decision[] = [];
  private pay: typeof fetch;
  private http: x402HTTPClient;
  private current: Decision | null = null;

  constructor(secret: string, private budget: Budget, private name = "agent") {
    const signer = createEd25519Signer(secret, NETWORK);
    this.address = signer.address;
    const client = new x402Client().register("stellar:*", new ExactStellarScheme(signer));

    // Budget policy runs BEFORE any payment is signed.
    client.onBeforePaymentCreation(async ({ selectedRequirements: r }) => {
      const price = Number(r.amount) / USDC_DECIMALS;
      // Guard: who gets paid, and in what token. A server can change both in its 402 response.
      if (this.budget.allowedPayees && !this.budget.allowedPayees.includes(r.payTo)) {
        this.current = { ...this.base(), decision: "blocked", amountUsdc: price,
          reason: `payee ${r.payTo.slice(0, 6)}…${r.payTo.slice(-6)} is not on the allowlist` };
        return { abort: true as const, reason: this.current.reason };
      }
      if (this.budget.allowedAssets && !this.budget.allowedAssets.includes(r.asset)) {
        this.current = { ...this.base(), decision: "blocked", amountUsdc: price,
          reason: `token ${r.asset.slice(0, 6)}…${r.asset.slice(-6)} is not on the allowlist` };
        return { abort: true as const, reason: this.current.reason };
      }
      const spent = readSpent();
      if (price > this.budget.maxPerCall) {
        this.current = { ...this.base(), decision: "skipped", amountUsdc: price,
          reason: `price ${price} exceeds per-call limit ${this.budget.maxPerCall}` };
        return { abort: true as const, reason: this.current.reason };
      }
      if (spent + price > this.budget.dailyCap) {
        this.current = { ...this.base(), decision: "skipped", amountUsdc: price,
          reason: `would bring today's spend to ${(spent + price).toFixed(4)}, over daily cap ${this.budget.dailyCap}` };
        return { abort: true as const, reason: this.current.reason };
      }
    });

    this.http = new x402HTTPClient(client);
    this.pay = wrapFetchWithPayment(fetch, this.http);
  }

  private pending = "";
  private base() { return { time: new Date().toISOString(), url: this.pending }; }

  /** Call a paid endpoint. Pays only if the budget policy allows it. */
  async call(url: string): Promise<{ status: number; body?: unknown; decision: Decision }> {
    this.pending = url;
    this.current = null;
    let res: Response;
    try {
      res = await this.pay(url);
    } catch (e: any) {
      const d = this.current ?? { ...this.base(), decision: "error" as const, reason: String(e?.message ?? e) };
      this.decisions.push(d);
      return { status: 0, decision: d };
    }

    let d: Decision;
    const settle = this.safeSettle(res);
    if (settle?.success) {
      const price = settle.amount ? Number(settle.amount) / USDC_DECIMALS : undefined;
      if (price) writeSpent(readSpent() + price);
      d = { ...this.base(), decision: "paid", reason: "within budget", amountUsdc: price,
        txHash: settle.transaction, explorer: EXPLORER_TX + settle.transaction };
    } else if (res.ok) {
      d = { ...this.base(), decision: "free", reason: "no payment required" };
    } else {
      d = { ...this.base(), decision: "error", reason: `HTTP ${res.status}` };
    }
    this.decisions.push(d);
    const body = res.ok ? await res.json().catch(() => undefined) : undefined;
    return { status: res.status, body, decision: d };
  }

  private safeSettle(res: Response) {
    try { return this.http.getPaymentSettleResponse((n) => res.headers.get(n)); }
    catch { return null; }
  }

  log(d: Decision) {
    const tag = { paid: "PAID   ", skipped: "SKIPPED", blocked: "BLOCKED", free: "FREE   ", error: "ERROR  " }[d.decision];
    const amt = d.amountUsdc !== undefined ? ` $${d.amountUsdc}` : "";
    console.log(`[${this.name}] ${tag}${amt}  ${d.url}\n          why: ${d.reason}` +
      (d.explorer ? `\n          tx:  ${d.explorer}` : ""));
  }
}
