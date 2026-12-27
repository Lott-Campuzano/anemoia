"use strict";

const DEFAULT_SUPABASE_URL = "https://llhtwmbtpuzjuzijufnl.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_7VBedrNmI8DrqOO1xTmTVw_TY5KSx20";

function getConfig() {
  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const publishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY).trim();
  return { supabaseUrl, publishableKey };
}

async function fetchSupabaseRest(supabaseUrl, publishableKey, path) {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method: "GET",
    headers: {
      apikey: publishableKey,
      authorization: `Bearer ${publishableKey}`,
      accept: "application/json"
    },
    signal: AbortSignal.timeout(12000)
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Supabase REST (${res.status}): ${detail.slice(0, 180)}`);
  }

  return res.json();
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
    const [rawAuthors, rawPieces] = await Promise.all([
      fetchSupabaseRest(
        supabaseUrl,
        publishableKey,
        "anemoia_authors?select=id,slug,name,alias,bio,location,website,instagram,is_founder,is_demo,is_active,created_at&is_active=eq.true&order=is_founder.desc,created_at.asc"
      ),
      fetchSupabaseRest(
        supabaseUrl,
        publishableKey,
        "anemoia_pieces?select=id,slug,author_id,author_name,title,form,year,epigraph,body,author_note,dedication,reading_minutes,featured,is_demo,is_published,sort_order,created_at&is_published=eq.true&order=sort_order.asc,created_at.desc"
      )
    ]);

    const allAuthors = Array.isArray(rawAuthors) ? rawAuthors : [];
    const allPieces = Array.isArray(rawPieces) ? rawPieces : [];

    // Auto-retiring Demo Pattern (La Freqüencia 2.0):
    // Real community pieces always lead; demo pieces shrink slot-by-slot until 0 remain.
    const realPieces = allPieces.filter((piece) => !piece.is_demo);
    const demoPieces = allPieces.filter((piece) => piece.is_demo === true);
    const demoLimit = Math.max(0, 4 - realPieces.length);
    const activeDemos = demoPieces.slice(0, demoLimit);
    const activePieces = [...realPieces, ...activeDemos];

    const activeAuthorIds = new Set(activePieces.map((piece) => piece.author_id).filter(Boolean));
    const authors = allAuthors.filter((author) => !author.is_demo || activeAuthorIds.has(author.id));

    res.setHeader("Cache-Control", "public, s-maxage=15, stale-while-revalidate=60");
    res.statusCode = 200;

    if (req.method === "HEAD") {
      res.end();
      return;
    }

    res.end(JSON.stringify({
      ok: true,
      source: "vercel+supabase",
      authors,
      pieces: activePieces,
      meta: {
        realCount: realPieces.length,
        activeDemoCount: activeDemos.length,
        totalDemoInDb: demoPieces.length
      }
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
