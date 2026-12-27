"use strict";

/* ==========================================================================
   ANEMOIA · Vercel Serverless Endpoint GET /api/catalog
   --------------------------------------------------------------------------
   Consulta la Edge Function aislada `anemoia-api` de Supabase (esquema
   dedicado `anemoia`, rol `app_anemoia`) y devuelve autores y textos con
   retiro automático de demos (La Freqüencia 2.0) y caché corta en borde.
   ========================================================================== */

const DEFAULT_SUPABASE_URL = "https://llhtwmbtpuzjuzijufnl.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_7VBedrNmI8DrqOO1xTmTVw_TY5KSx20";

function getConfig() {
  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const publishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY).trim();
  return { supabaseUrl, publishableKey };
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: "Método no permitido." }));
    return;
  }

  const { supabaseUrl, publishableKey } = getConfig();

  try {
    const upstream = await fetch(`${supabaseUrl}/functions/v1/anemoia-api`, {
      method: "GET",
      headers: {
        apikey: publishableKey,
        authorization: `Bearer ${publishableKey}`,
        accept: "application/json"
      },
      signal: AbortSignal.timeout(12000)
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      throw new Error(`Supabase anemoia-api (${upstream.status}): ${detail.slice(0, 180)}`);
    }

    const payload = await upstream.json();
    const authors = Array.isArray(payload?.authors) ? payload.authors : [];
    const pieces = Array.isArray(payload?.pieces) ? payload.pieces : [];
    const meta = payload?.meta || {
      realCount: pieces.filter((p) => !p.is_demo).length,
      activeDemoCount: pieces.filter((p) => p.is_demo === true).length,
      totalDemoInDb: pieces.filter((p) => p.is_demo === true).length
    };

    res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=60");
    res.statusCode = 200;

    if (req.method === "HEAD") {
      res.end();
      return;
    }

    res.end(JSON.stringify({
      ok: true,
      source: "vercel+supabase-isolated",
      authors,
      pieces,
      meta
    }));
  } catch (err) {
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 502;
    res.end(JSON.stringify({
      ok: false,
      error: "No se pudo consultar el catálogo literario en Supabase.",
      detail: err instanceof Error ? err.message : "Error de red"
    }));
  }
};
