import "dotenv/config";

export function need(name: string): string {
  const v = process.env[name];
  if (!v || v.includes("...")) {
    console.error(`Missing env var ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
  return v;
}

export const NETWORK = (process.env.STELLAR_NETWORK ?? "stellar:testnet") as `${string}:${string}`;
export const PORT = Number(process.env.PORT ?? 3001);
export const BASE_URL = process.env.SERVER_URL ?? `http://localhost:${PORT}`;
export const EXPLORER_TX = NETWORK === "stellar:pubnet"
  ? "https://stellar.expert/explorer/public/tx/"
  : "https://stellar.expert/explorer/testnet/tx/";
