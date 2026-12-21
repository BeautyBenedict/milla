import type { Request, Response } from "express";

const HORIZON = (process.env.HORIZON_URL ??
  "https://horizon-testnet.stellar.org").replace(/\/$/, "");

/** GET /markdown?url=https://... -> readable markdown of a public web page */
export async function markdown(req: Request, res: Response) {
  const raw = String(req.query.url ?? "");
  let target: URL;
  try {
    target = new URL(raw);
    if (!["http:", "https:"].includes(target.protocol)) throw new Error();
  } catch {
    res.status(400).json({ error: "Provide ?url=https://..." });
    return;
  }
  const r = await fetch(target, { headers: { "user-agent": "milla/1.0" }, redirect: "follow" });
  if (!r.ok) {
    res.status(502).json({ error: `Upstream returned ${r.status}` });
    return;
  }
  const html = await r.text();
  res.json({ url: target.toString(), markdown: htmlToMarkdown(html) });
}

/** GET /account?address=G... -> profile and simple risk flags from Horizon */
export async function account(req: Request, res: Response) {
  const address = String(req.query.address ?? "");
  if (!/^G[A-Z2-7]{55}$/.test(address)) {
    res.status(400).json({ error: "Provide ?address=G... (Stellar public key)" });
    return;
  }
  const a = await fetch(`${HORIZON}/accounts/${address}`);
  if (a.status === 404) {
    res.status(404).json({ error: "Account not found on this network" });
    return;
  }
  const acct: any = await a.json();
  const ops: any = await (await fetch(
    `${HORIZON}/accounts/${address}/operations?order=asc&limit=1`)).json();
  const recent: any = await (await fetch(
    `${HORIZON}/accounts/${address}/operations?order=desc&limit=10`)).json();

  const created = ops?._embedded?.records?.[0]?.created_at ?? null;
  const ageDays = created ? Math.floor((Date.now() - Date.parse(created)) / 86400000) : null;
  const trustlines = (acct.balances as any[]).filter((b) => b.asset_type !== "native");
  const xlm = (acct.balances as any[]).find((b) => b.asset_type === "native")?.balance ?? "0";
  const recentOps: any[] = recent?._embedded?.records ?? [];

  const flags: string[] = [];
  if (ageDays !== null && ageDays < 7) flags.push("new_account");
  if (Number(xlm) < 2) flags.push("low_xlm_balance");
  if (trustlines.length === 0) flags.push("no_trustlines");
  if (acct.signers?.length > 1) flags.push("multisig");
  if (acct.flags?.auth_required || acct.flags?.auth_revocable) flags.push("issuer_flags_set");
  if (recentOps.length === 0) flags.push("no_recent_activity");

  res.json({
    address,
    createdAt: created,
    ageDays,
    xlmBalance: xlm,
    trustlines: trustlines.map((t) => ({
      asset: `${t.asset_code}:${t.asset_issuer}`, balance: t.balance })),
    signerCount: acct.signers?.length ?? 0,
    recentOperationTypes: recentOps.map((o) => o.type),
    riskFlags: flags,
  });
}

function htmlToMarkdown(html: string): string {
  let s = html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  s = s
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, l, t) => `\n\n${"#".repeat(+l)} ${strip(t)}\n\n`)
    .replace(/<a [^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, h, t) => `[${strip(t)}](${h})`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, t) => `\n- ${strip(t)}`)
    .replace(/<(p|div|br|tr)[^>]*>/gi, "\n")
    .replace(/<\/(p|div|tr)>/gi, "\n");
  return decode(s.replace(/<[^>]+>/g, "")).replace(/\n{3,}/g, "\n\n").trim();
}
const strip = (t: string) => t.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const decode = (t: string) => t
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
