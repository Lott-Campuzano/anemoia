"use strict";

const DEFAULT_SUPABASE_URL = "https://llhtwmbtpuzjuzijufnl.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_7VBedrNmI8DrqOO1xTmTVw_TY5KSx20";

function getConfig() {
  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const publishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY).trim();
  return { supabaseUrl, publishableKey };
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: "Método no permitido." }));
    return;
  }

  const { supabaseUrl, publishableKey } = getConfig();
  const startedAt = Date.now();

  try {
    const upstream = await fetch(
      `${supabaseUrl}/functions/v1/anemoia-api?check=health`,
      {
        method: "GET",
        headers: {
          apikey: publishableKey,
          authorization: `Bearer ${publishableKey}`,
          accept: "application/json"
        },
        signal: AbortSignal.timeout(8000)
      }
    );

    const latencyMs = Date.now() - startedAt;
    const reachable = upstream.ok;
    res.statusCode = reachable ? 200 : 503;

    if (req.method === "HEAD") {
      res.end();
      return;
    }

    res.end(JSON.stringify({
      ok: reachable,
      app: "anemoia",
      runtime: "vercel-node",
      isolated: true,
      schema: "anemoia",
      supabase: {
        reachable,
        status: upstream.status,
        latencyMs
      },
      timestamp: new Date().toISOString()
    }));
  } catch (err) {
    res.statusCode = 503;
    res.end(JSON.stringify({
      ok: false,
      app: "anemoia",
      runtime: "vercel-node",
      supabase: {
        reachable: false,
        latencyMs: Date.now() - startedAt,
        error: err instanceof Error ? err.message : "Error de red"
      },
      timestamp: new Date().toISOString()
    }));
  }
};
