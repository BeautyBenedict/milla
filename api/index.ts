// Vercel entry point: the whole Express app runs as one serverless function.
// The app is loaded lazily so that a startup error (for example a missing environment variable)
// is returned as readable JSON instead of an opaque FUNCTION_INVOCATION_FAILED page.
import type { IncomingMessage, ServerResponse } from "node:http";

let appPromise: Promise<(req: IncomingMessage, res: ServerResponse) => void> | undefined;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    appPromise ??= import("../server/app.js").then((m) => m.default as any);
    const app = await appPromise;
    return app(req, res);
  } catch (e: any) {
    appPromise = undefined; // retry on the next request
    res.statusCode = 500;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({
      startupError: String(e?.message ?? e).slice(0, 600),
      stack: String(e?.stack ?? "").split("\n").slice(0, 8),
    }, null, 2));
  }
}
