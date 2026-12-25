import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SEED_PAYMENTS } from "./seed.js";

export interface PaymentRecord {
  time: string;
  route: string;
  payer: string;
  amountUsdc: string; // human units, e.g. "0.01"
  txHash: string;
  network: string;
}

// Serverless hosts (Vercel) only allow writes to the temp dir, and it does not survive restarts.
const ON_VERCEL = !!process.env.VERCEL;
const FILE = ON_VERCEL
  ? path.join(os.tmpdir(), "milla-payments.json")
  : path.resolve(process.cwd(), "data", "payments.json");
// The hosted demo also lists the real earlier payments from PROOF.md. Locally this is off by default,
// so a fresh clone only shows payments it made itself.
const USE_SEED = ON_VERCEL || process.env.DEMO_SEED === "1";

function readLive(): PaymentRecord[] {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return [];
  }
}

export function readPayments(): PaymentRecord[] {
  const live = readLive();
  if (!USE_SEED) return live;
  const seen = new Set(live.map((p) => p.txHash));
  return [...SEED_PAYMENTS.filter((p) => !seen.has(p.txHash)), ...live];
}

export function appendPayment(rec: PaymentRecord): void {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const all = readLive();
  all.push(rec);
  fs.writeFileSync(FILE, JSON.stringify(all, null, 2));
}
