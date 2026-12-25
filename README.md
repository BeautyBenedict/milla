# Milla

Pay-per-call API for AI agents on Stellar. Agents pay in USDC over [x402](https://www.x402.org/),
a budget policy decides what is worth paying for, and a dashboard links every payment to its
on-chain transaction.

Built for **Stellar Hacks: Full Orbit** (DoraHacks). All code was written during the hackathon window.

## What it does

- **Server** (`server/`): an Express API with two paid endpoints. A request without payment gets
  `402 Payment Required` with a USDC price. A request with a valid signed payment gets the data.
  - `GET /markdown?url=` fetches a public web page and returns readable markdown. $0.01
  - `GET /account?address=` returns a Stellar account profile and simple risk flags (account age,
    XLM balance, trustlines, signers, recent operations) from Horizon. $0.01
- **Agent** (`agent/`): an x402 client with a spending policy that runs *before* a payment is signed:
  a maximum price per call, a daily cap, and a **payment guard** (allowed payee addresses and allowed
  token). A plain x402 client pays whatever the 402 response says. Here, if an API changes who gets paid
  or in what token, the agent blocks it. Every decision (paid, skipped or blocked, and why) is logged.
- **Catalog** (`GET /api/catalog`, free): machine-readable list of what the server sells and for how much,
  so an agent can discover prices before it buys.
- **Dashboard** (`public/`): revenue per route and per payer, plus every settled payment with a
  link to the transaction on Stellar Expert.

## Who it is for

Developers who want to sell an API to AI agents without building accounts or billing, and
developers building agents who need hard limits on what an agent can spend.

## How it works

1. Agent calls an endpoint. Server answers `402` with price, asset (USDC) and `payTo`.
2. The agent checks its budget. Over the limit: it refuses and logs why. Otherwise it signs a
   Soroban authorization entry for the USDC transfer.
3. The agent retries with the signed payment. The server sends it to the facilitator
   ([Built on Stellar](https://developers.stellar.org/docs/build/agentic-payments/x402/built-on-stellar),
   OpenZeppelin Relayer) which verifies and settles it on-chain.
4. The server returns the data, and records the payer, amount and transaction hash in
   `data/payments.json`, which the dashboard reads.

Packages: `@x402/stellar`, `@x402/express`, `@x402/fetch`, `@x402/core`.

## Live demo

A hosted version runs on Vercel (Stellar testnet): **https://milla-alpha.vercel.app/**

It has a **Try it live** panel: one button shows the `402 Payment Required` response an unpaid call gets,
and one runs the budgeted agent with real testnet payments, showing each paid call (with its transaction
link) and a tight-budget agent refusing to pay. The dashboard below it lists settled payments, including the
verified ones from earlier runs in [PROOF.md](PROOF.md).

## How to run (testnet)

Requires Node 22+.

```bash
git clone <this repo> && cd milla
npm install
cp .env.example .env
```

**1. Create two testnet accounts** (seller and agent), for example with the Stellar CLI:

```bash
stellar keys generate --network testnet seller
stellar keys generate --network testnet agent
stellar keys address seller   # -> SELLER_ADDRESS
stellar keys show agent       # -> AGENT_SECRET
```

**2. Fund them.** Get testnet XLM at <https://lab.stellar.org/account/fund>. On the same page add a
USDC trustline to **both** accounts (the seller cannot receive USDC without one). Then get testnet
USDC for the **agent** at <https://faucet.circle.com> (choose Stellar Testnet).

**3. Facilitator key.** Generate one at <https://channels.openzeppelin.com/testnet/gen> and put it
in `FACILITATOR_API_KEY`.

**4. Run the demo: one command.**

```bash
npm run demo:all
```

This starts the server, runs the agent demo (three paid calls, then a second agent with a too-small
budget refusing to pay), and keeps the dashboard up at <http://localhost:3001/> until you press Ctrl+C.

To run the two parts separately, use `npm run server` in one terminal and `npm run demo` in another.
(`npm run all` is the author's helper: it also commits `PROOF.md` and pushes. Judges do not need it.)

The dashboard lists every settled payment with a link to its transaction.

Environment variables are documented in `.env.example`. Never commit `.env`.

## Verified on-chain

Real settled payments from runs on Stellar testnet (Dec 25 2026), with a link to each transaction,
are in [PROOF.md](PROOF.md). It is generated from the payment log by `npm run proof`.

- Seller (receives USDC): `GCNAMJGELIQVGG7TZ5PMUXHKJYI2L4EXHVKWG4DMVNMS6JAIYDO4Z2MO`
- Agent (pays USDC): `GDRTWIFOAM44SFMIOKMIZJM66IPYSJ6E6J2JL2HDZFAWXC6LQZTGBIWS`
- USDC issuer (Circle testnet): `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`

## What is unfinished or simplified

- `/rogue-offer` is a **simulated** hostile seller that exists only to demonstrate the payment guard. It is
  on the same server, not a real third party. The guard checks the payee address and token contract; it does
  not yet detect sudden price changes.
- Testnet only. Mainnet needs `STELLAR_NETWORK=stellar:pubnet`, a mainnet RPC URL and facilitator key
  (not tested).
- The markdown converter is a small regex-based one, good for article-style pages, not a full HTML parser.
- `/markdown` fetches URLs for the caller. It blocks private, loopback and link-local hosts and does not
  follow redirects, but it is a basic guard, not a full SSRF defence. Add an allowlist before real use.
- Payment log and agent ledger are JSON files, not a database. On the hosted (Vercel) demo they live in
  the instance's temp folder, so new payments disappear when the instance restarts; the earlier verified
  payments are always shown because they are bundled from PROOF.md.
- The hosted demo signs with a throwaway testnet agent key held in an environment variable, rate limited
  to a few runs per minute. It has no value outside testnet.
- Testnet resets periodically and wipes accounts, so re-run the setup steps if payments start failing.
- The full flow (402, signed payment, facilitator settlement, payment log) has been run end to end on
  testnet; see PROOF.md. Mainnet and any other facilitator have not been tested.

## License

MIT
