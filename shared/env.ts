import "dotenv/config";

export function need(name: string): string {
  const v = process.env[name];
  if (!v || v.includes("...")) {
    const msg = `Missing env var ${name}. Copy .env.example to .env and fill it in.`;
    // On a hosted deployment, throw so the error is reported; on the command line, exit cleanly.
    if (process.env.VERCEL) throw new Error(msg);
    console.error(msg);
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
