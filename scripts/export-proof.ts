import fs from "node:fs";
import path from "node:path";
import { EXPLORER_TX, NETWORK } from "../shared/env.js";

const file = path.resolve(process.cwd(), "data", "payments.json");
if (!fs.existsSync(file)) {
  console.error("No data/payments.json yet. Run the server and the demo first.");
  process.exit(1);
}
const rows: any[] = JSON.parse(fs.readFileSync(file, "utf8"));
const lines = [
  "# Verified on-chain",
  "",
  `Settled x402 payments from a real run of this project on \`${NETWORK}\`.`,
  "Each transaction can be opened on Stellar Expert.",
  "",
  "| Time (UTC) | Route | Payer | USDC | Transaction |",
  "| --- | --- | --- | --- | --- |",
  ...rows.map((r) =>
    `| ${r.time} | \`${r.route}\` | \`${r.payer}\` | ${r.amountUsdc} | [${r.txHash}](${EXPLORER_TX}${r.txHash}) |`),
  "",
];
fs.writeFileSync("PROOF.md", lines.join("\n"));
console.log(`Wrote PROOF.md with ${rows.length} payment(s).`);
