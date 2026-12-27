/* ==========================================================================
   ANEMOIA — Cliente híbrido Vercel + Supabase (REST y Edge Function)
   --------------------------------------------------------------------------
   - En Vercel: consulta primero `/api/catalog` (GET) y `/api/community` (POST)
     en el mismo origen.
   - En local (file:// o servidor estático sin API): cambia transparentemente
     a la Edge Function aislada `anemoia-api` (esquema `anemoia`, rol `app_anemoia`).
   - Sin conexión: activa el respaldo local de `assets/js/data.js` aplicando
     el mismo patrón de retiro automático de textos demo (La Freqüencia 2.0).
   ========================================================================== */
(function (global) {
  "use strict";

  const SUPABASE_URL = "https://llhtwmbtpuzjuzijufnl.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_7VBedrNmI8DrqOO1xTmTVw_TY5KSx20";
  const DIRECT_API_URL = `${SUPABASE_URL}/functions/v1/anemoia-api`;
  const APP = "anemoia";
  const TOKEN_KEY = "anemoia.admin.session.v1";

  function canUseSameOriginApi() {
    return (
      typeof window !== "undefined" &&
      window.location &&
      (window.location.protocol === "http:" || window.location.protocol === "https:")
    );
  }

  function getAdminToken() {
    try {
      const raw = sessionStorage.getItem(TOKEN_KEY);
      if (!raw) return "";
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.token) return "";
      if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
        sessionStorage.removeItem(TOKEN_KEY);
        return "";
      }
      return String(parsed.token);
    } catch {
      return "";
    }
  }

  function setAdminSession(token, expiresAt) {
    try {
      sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt }));
    } catch {
      /* sessionStorage unavailable */
    }
  }

  function clearAdminSession() {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  }

  function estimateMinutes(text) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 145));
  }

  function normalizeAuthor(row) {
    const isDemo = Boolean(row.is_demo ?? row.isDemo);
    return {
      id: String(row.id || row.slug || ""),
      slug: String(row.slug || row.id || ""),
      name: String(row.name || "Autor sin nombre"),
      alias: String(row.alias || ""),
      bio: String(row.bio || ""),
      location: String(row.location || ""),
      email: String(row.email || ""),
      website: String(row.website || ""),
      instagram: String(row.instagram || "").replace(/^@/, ""),
      is_founder: Boolean(row.is_founder),
      is_demo: isDemo,
      isDemo,
      is_active: row.is_active !== false,
      created_at: row.created_at || ""
    };
  }

  function normalizePiece(row) {
    const isDemo = Boolean(row.is_demo ?? row.isDemo);
    const body = String(row.body || "");
    const mins = Number(row.reading_minutes);
    return {
      id: String(row.id || row.slug || ""),
      slug: String(row.slug || row.id || ""),
      author_id: String(row.author_id || ""),
      author_name: String(row.author_name || "Autor invitado"),
      title: String(row.title || "Sin título"),
      form: String(row.form || "poesia").toLowerCase(),
      year: String(row.year || ""),
      epigraph: String(row.epigraph || ""),
      body,
      author_note: String(row.author_note || row.authorNote || ""),
      dedication: String(row.dedication || ""),
      reading_minutes: Number.isFinite(mins) && mins > 0 ? mins : estimateMinutes(body),
      featured: Boolean(row.featured),
      is_demo: isDemo,
      isDemo,
      is_published: row.is_published !== false,
      sort_order: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
      created_at: row.created_at || ""
    };
  }

  function applyAutoRetiringDemo(rawAuthors, rawPieces) {
    const normalizedPieces = (Array.isArray(rawPieces) ? rawPieces : [])
      .map(normalizePiece)
      .filter((p) => p.is_published);
    const normalizedAuthors = (Array.isArray(rawAuthors) ? rawAuthors : [])
      .map(normalizeAuthor)
      .filter((a) => a.is_active);

    const realPieces = normalizedPieces.filter((piece) => !piece.is_demo);
    const demoPieces = normalizedPieces.filter((piece) => piece.is_demo === true);
    const demoLimit = Math.max(0, 4 - realPieces.length);
    const activeDemos = demoPieces.slice(0, demoLimit);
    const activePieces = [...realPieces, ...activeDemos];

    const activeAuthorIds = new Set(activePieces.map((piece) => piece.author_id).filter(Boolean));
    const authors = normalizedAuthors.filter((author) => !author.is_demo || activeAuthorIds.has(author.id));

    return {
      authors,
      pieces: activePieces,
      meta: {
        realCount: realPieces.length,
        activeDemoCount: activeDemos.length,
        totalDemoInDb: demoPieces.length
      }
    };
  }

  async function directCatalogGet() {
    const res = await fetch(DIRECT_API_URL, {
      method: "GET",
      headers: {
        apikey: PUBLISHABLE_KEY,
        authorization: `Bearer ${PUBLISHABLE_KEY}`,
        accept: "application/json"
      },
      cache: "no-store"
    });
    if (!res.ok) throw new Error(`Supabase anemoia-api (${res.status})`);
    return res.json();
  }

  async function fetchCatalog() {
    // 1) Try same-origin Vercel API first
    if (canUseSameOriginApi()) {
      try {
        const res = await fetch("/api/catalog", {
          headers: { accept: "application/json" }
        });
        const contentType = res.headers.get("content-type") || "";
        if (res.ok && contentType.includes("application/json")) {
          const data = await res.json();
          if (data && data.ok && Array.isArray(data.pieces)) {
            const pieces = data.pieces.map(normalizePiece);
            const authors = (Array.isArray(data.authors) ? data.authors : []).map(normalizeAuthor);
            const realCount = Number(data.meta?.realCount ?? pieces.filter((p) => !p.is_demo).length);
            const activeDemoCount = Number(data.meta?.activeDemoCount ?? pieces.filter((p) => p.is_demo).length);
            const totalDemoInDb = Number(data.meta?.totalDemoInDb ?? activeDemoCount);
            return {
              ok: true,
              source: data.source || "vercel+supabase-isolated",
              authors,
              pieces,
              meta: { realCount, activeDemoCount, totalDemoInDb }
            };
          }
        }
      } catch {
        /* Local static server or offline — proceed to isolated Edge Function fallback */
      }
    }

    // 2) Direct isolated Supabase Edge Function fallback
    try {
      const direct = await directCatalogGet();
      if (direct && direct.ok && Array.isArray(direct.pieces)) {
        const pieces = direct.pieces.map(normalizePiece);
        const authors = (Array.isArray(direct.authors) ? direct.authors : []).map(normalizeAuthor);
        const realCount = Number(direct.meta?.realCount ?? pieces.filter((p) => !p.is_demo).length);
        const activeDemoCount = Number(direct.meta?.activeDemoCount ?? pieces.filter((p) => p.is_demo).length);
        const totalDemoInDb = Number(direct.meta?.totalDemoInDb ?? activeDemoCount);
        return {
          ok: true,
          source: direct.source || "supabase-isolated",
          authors,
          pieces,
          meta: { realCount, activeDemoCount, totalDemoInDb }
        };
      }
    } catch (err) {
      console.warn("Anemoia · respaldo local activado:", err instanceof Error ? err.message : err);
    }

    // 3) Offline local fallback (assets/js/data.js)
    const fb = global.ANEMOIA_FALLBACK || { authors: [], pieces: [] };
    const result = applyAutoRetiringDemo(fb.authors, fb.pieces);
    return { ok: true, source: "local", ...result };
  }

  async function postJson(url, headers, bodyObj) {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(bodyObj)
    });
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      const err = new Error(`Respuesta no JSON (${res.status})`);
      err.status = res.status;
      err.notJson = true;
      throw err;
    }
    const data = await res.json().catch(() => ({ ok: false, error: "Respuesta JSON inválida." }));
    return { res, data };
  }

  async function callApi(action, payload = {}, options = {}) {
    const token = options.adminToken ?? getAdminToken();
    const bodyObj = { app: APP, action, ...payload };

    let outcome = null;

    // 1) Try same-origin Vercel proxy first
    if (canUseSameOriginApi()) {
      const proxyHeaders = { "content-type": "application/json", accept: "application/json" };
      if (token && !options.publicOnly) proxyHeaders["x-admin-token"] = token;
      try {
        const attempt = await postJson("/api/community", proxyHeaders, bodyObj);
        if (attempt.res.status !== 404 && attempt.res.status !== 405) {
          outcome = attempt;
        }
      } catch (err) {
        if (!err || (!err.notJson && err.status !== 404 && err.status !== 405)) {
          // Network or local static server without /api — fall back to direct Edge Function
        }
      }
    }

    // 2) Fallback to direct Supabase Edge Function
    if (!outcome) {
      const directHeaders = {
        "content-type": "application/json",
        accept: "application/json",
        apikey: PUBLISHABLE_KEY,
        authorization: `Bearer ${PUBLISHABLE_KEY}`
      };
      if (token && !options.publicOnly) directHeaders["x-admin-token"] = token;
      outcome = await postJson(DIRECT_API_URL, directHeaders, bodyObj);
    }

    const { res, data } = outcome;
    if (!res.ok || data.ok === false) {
      if (res.status === 401 && !options.publicOnly && action !== "admin.login") {
        clearAdminSession();
      }
      const err = new Error(data.error || `Error del servidor (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  global.AnemoiaAPI = {
    APP,
    SUPABASE_URL,
    getAdminToken,
    setAdminSession,
    clearAdminSession,
    fetchCatalog,
    callApi,
    normalizeAuthor,
    normalizePiece,

    // Invite portal
    verifyInvite: (token) => callApi("invite.verify", { token }, { publicOnly: true }),
    submitInvite: (token, payload) => callApi("invite.submit", { token, payload }, { publicOnly: true }),

    // Curator admin
    adminLogin: async (password) => {
      const res = await callApi("admin.login", { password }, { publicOnly: true });
      setAdminSession(res.token, res.expiresAt);
      return res;
    },
    adminSession: () => callApi("admin.session"),
    adminDashboard: () => callApi("admin.dashboard"),
    adminChangePassword: (currentPassword, newPassword) =>
      callApi("admin.change_password", { currentPassword, newPassword }),
    createInvite: (opts) => callApi("invites.create", opts),
    revokeInvite: (id) => callApi("invites.revoke", { id }),
    approveSubmission: (id, reviewerNote = "") =>
      callApi("submissions.approve", { id, reviewerNote }),
    rejectSubmission: (id, reviewerNote = "") =>
      callApi("submissions.reject", { id, reviewerNote }),
    savePiece: (piece) => callApi("pieces.save", { piece }),
    deletePiece: (id) => callApi("pieces.delete", { id }),
    saveAuthor: (author) => callApi("authors.save", { author }),
    deleteAuthor: (id) => callApi("authors.delete", { id }),
    purgeDemos: () => callApi("demos.purge", {})
  };
})(window);
