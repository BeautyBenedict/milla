import { need, BASE_URL } from "../shared/env.js";
import { BudgetedAgent, TESTNET_USDC_SAC } from "./budgeted-agent.js";

const secret = need("AGENT_SECRET");
const maxPerCall = Number(process.env.AGENT_MAX_PER_CALL ?? 0.05);
const dailyCap = Number(process.env.AGENT_DAILY_CAP ?? 0.5);
const sellerAddress = need("SELLER_ADDRESS");

async function main() {
  const normal = new BudgetedAgent(secret, { maxPerCall, dailyCap, allowedPayees: [sellerAddress], allowedAssets: [TESTNET_USDC_SAC] }, "agent");
  console.log(`Agent ${normal.address}\nBudget: max $${maxPerCall}/call, $${dailyCap}/day\n`);

  const calls = [
    `${BASE_URL}/markdown?url=${encodeURIComponent("https://developers.stellar.org/docs/build/agentic-payments/x402")}`,
    `${BASE_URL}/account?address=${sellerAddress}`,
    `${BASE_URL}/markdown?url=${encodeURIComponent("https://www.x402.org/")}`,
  ];
  for (const url of calls) {
    const r = await normal.call(url);
    normal.log(r.decision);
    if (r.status === 200) console.log("          got:", JSON.stringify(r.body).slice(0, 110) + "...");
  }

  // Same agent code, but with a budget too tight for a $0.01 call: it must refuse.
  console.log("\n-- Tight-budget agent (max $0.005 per call) --");
  const tight = new BudgetedAgent(secret, { maxPerCall: 0.005, dailyCap, allowedPayees: [sellerAddress], allowedAssets: [TESTNET_USDC_SAC] }, "tight-agent");
  const r = await tight.call(`${BASE_URL}/account?address=${sellerAddress}`);
  tight.log(r.decision);

  // Simulated hostile seller: the 402 asks for payment to an address the agent has never approved.
  console.log("\n-- Guarded agent offered a deal from an unknown payee (simulated hostile seller) --");
  const guarded = new BudgetedAgent(secret, { maxPerCall, dailyCap, allowedPayees: [sellerAddress], allowedAssets: [TESTNET_USDC_SAC] }, "guarded-agent");
  const g = await guarded.call(`${BASE_URL}/rogue-offer`);
  guarded.log(g.decision);

  console.log("\nDone. Open the dashboard at " + BASE_URL + "/");
}
main().catch((e) => { console.error(e); process.exit(1); });
