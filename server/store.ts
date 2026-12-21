import fs from "node:fs";
import path from "node:path";

export interface PaymentRecord {
  time: string;
  route: string;
  payer: string;
  amountUsdc: string; // human units, e.g. "0.01"
  txHash: string;
  network: string;
}

const FILE = path.resolve(process.cwd(), "data", "payments.json");

export function readPayments(): PaymentRecord[] {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return [];
  }
}

export function appendPayment(rec: PaymentRecord): void {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const all = readPayments();
  all.push(rec);
  fs.writeFileSync(FILE, JSON.stringify(all, null, 2));
}
