import type { PaymentRecord } from "./store.js";

/** Real settled testnet payments from earlier runs (also listed in PROOF.md). Shown on the hosted demo
 *  so the dashboard is never empty on a fresh serverless instance. Every one links to its on-chain tx. */
export const SEED_PAYMENTS: PaymentRecord[] = [
  {
    "time": "2026-12-25T07:02:55.762Z",
    "route": "/markdown",
    "payer": "GDRTWIFOAM44SFMIOKMIZJM66IPYSJ6E6J2JL2HDZFAWXC6LQZTGBIWS",
    "amountUsdc": "0.0100",
    "txHash": "767fc4dffad580076bdff45981d07c756cb0e11055a9d5d499df75e3e1bac0c1",
    "network": "stellar:testnet"
  },
  {
    "time": "2026-12-25T07:03:00.385Z",
    "route": "/account",
    "payer": "GDRTWIFOAM44SFMIOKMIZJM66IPYSJ6E6J2JL2HDZFAWXC6LQZTGBIWS",
    "amountUsdc": "0.0100",
    "txHash": "2e647a9ee5640c9f49025960ec48910fbc4e280442f17bfe5f13d61f1f58069c",
    "network": "stellar:testnet"
  },
  {
    "time": "2026-12-25T07:08:16.524Z",
    "route": "/markdown",
    "payer": "GDRTWIFOAM44SFMIOKMIZJM66IPYSJ6E6J2JL2HDZFAWXC6LQZTGBIWS",
    "amountUsdc": "0.0100",
    "txHash": "13776508aeb6c240354752bfeea59fb028bfa41936ea1e51616429a4876e3c2f",
    "network": "stellar:testnet"
  },
  {
    "time": "2026-12-25T07:08:21.054Z",
    "route": "/account",
    "payer": "GDRTWIFOAM44SFMIOKMIZJM66IPYSJ6E6J2JL2HDZFAWXC6LQZTGBIWS",
    "amountUsdc": "0.0100",
    "txHash": "15be6f598dacd5298fca71f8d5327582270d12aaf390e292eece25ea9e790378",
    "network": "stellar:testnet"
  },
  {
    "time": "2026-12-25T07:08:25.360Z",
    "route": "/markdown",
    "payer": "GDRTWIFOAM44SFMIOKMIZJM66IPYSJ6E6J2JL2HDZFAWXC6LQZTGBIWS",
    "amountUsdc": "0.0100",
    "txHash": "538b454d4c6bfbdd83c39dfe162b945effb7542ba3053931bf3790c699b7b078",
    "network": "stellar:testnet"
  }
];
