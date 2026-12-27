"use strict";

const DEFAULT_SUPABASE_URL = "https://llhtwmbtpuzjuzijufnl.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_7VBedrNmI8DrqOO1xTmTVw_TY5KSx20";

function getConfig() {
  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const publishableKey = (process.env.SUPABASE_PUBLISHABLE_KEY || DEFAULT_PUBLISHABLE_KEY).trim();
  return { supabaseUrl, publishableKey };
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function parseJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const raw = typeof req.body === "string"
    ? req.body
    : Buffer.isBuffer(req.body)
      ? req.body.toString("utf8")
      : await readRawBody(req);
  if (!raw || !raw.trim()) return {};
  return JSON.parse(raw);
}

function extractClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket && req.socket.remoteAddress ? String(req.socket.remoteAddress) : "";
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: "Método no permitido." }));
    return;
  }

  let payload;
  try {
    payload = await parseJsonBody(req);
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ ok: false, error: "Cuerpo JSON inválido." }));
    return;
  }

  if (!payload || typeof payload !== "object" || typeof payload.action !== "string" || !payload.action.trim()) {
    res.statusCode = 400;
    res.end(JSON.stringify({ ok: false, error: "Falta la acción solicitada." }));
    return;
  }

  const { supabaseUrl, publishableKey } = getConfig();
  const upstreamUrl = `${supabaseUrl}/functions/v1/anemoia-api`;

  const headers = {
    "content-type": "application/json",
    apikey: publishableKey,
    authorization: `Bearer ${publishableKey}`,
    accept: "application/json"
  };

  const adminToken = req.headers["x-admin-token"];
  if (typeof adminToken === "string" && adminToken.trim()) {
    headers["x-admin-token"] = adminToken.trim();
  }

  const clientIp = extractClientIp(req);
  if (clientIp) {
    headers["x-forwarded-for"] = clientIp;
  }

  // Always lock requests proxied through this endpoint to the isolated Anemoia API.
  const forwardedBody = { ...payload, app: "anemoia" };

  try {
    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(forwardedBody),
      signal: AbortSignal.timeout(15000)
    });

    const text = await upstream.text();
    res.statusCode = upstream.status;

    try {
      const parsed = JSON.parse(text);
      res.end(JSON.stringify(parsed));
    } catch {
      res.end(JSON.stringify({
        ok: upstream.ok,
        error: upstream.ok ? undefined : `Respuesta inesperada del servidor (${upstream.status}).`
      }));
    }
  } catch (err) {
    res.statusCode = 502;
    res.end(JSON.stringify({
      ok: false,
      error: "No se pudo contactar con el servicio de Anemoia en Supabase.",
      detail: err instanceof Error ? err.message : "Error de red"
    }));
  }
};
