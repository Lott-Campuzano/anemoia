<div align="center">

<p align="center"><img src="assets/img/favicon.svg" width="84" height="84" alt="Anemoia" /></p>

# Anemoia

**An invite-only literary community archive for poetry, poetic prose, short essays, flash fiction, chronicles, and epistles.**  
Companion to **Mooral** (art & design) and **Hiperfoco** (photography) — built with zero-build vanilla HTML/CSS/JS, Vercel Serverless Functions, and Supabase.

**[English](#english)** · **[Español](#español)**

</div>

---

<a id="english"></a>
## English

### Editorial Philosophy

*Anemoia* — nostalgia for verses we have not lived yet.

Designed after independent print literary journals (*Acantilado*, *Sexto Piso*, *Faber & Faber*, *Granta*), Anemoia rejects algorithmic feeds, open spam walls, and visual noise. Every text is set in optical serif (`Newsreader`) paired with monospaced colophon typography (`JetBrains Mono`), a `62ch` reading measure that faithfully preserves line breaks and stanza spacing (`white-space: pre-wrap`), and an instant **Paper / Night** (`Papel / Noche`) reading theme persisted in `localStorage`.

### Pages

| Page | Clean URL | Purpose |
| --- | --- | --- |
| `index.html` | `/` | Literary front page with editorial masthead, featured reading spread, form filter pills (`Todas`, `Poesía`, `Prosa poética`, `Ensayo breve`, `Microcuento`), and responsive Reading Modal (`?texto=<slug>` deep-linking, `A- / A+` font controls, share link). |
| `archivo.html` | `/archivo` | Full searchable archive filtering by title, author, verse, epigraph, author slug (`?autor=<slug>`), and all six literary forms (`Poesía`, `Prosa poética`, `Ensayo breve`, `Microcuento`, `Crónica`, `Epístola`). |
| `autores.html` | `/autores` | Directory of published writers and poets with bio, location, verified links, and bibliographic lists opening straight into the Reading Modal. |
| `invitacion.html` | `/invitacion` | One-time invitation portal (`?token=ANEMOIA-XXXX-XXXX`). Verifies the token live against Supabase, offers a manuscript composer with real-time printed stanza preview, and submits to the curation queue while atomically consuming the token. |
| `admin.html` | `/admin` | Private curator desk (`noindex, nofollow`). Server-verified PBKDF2-SHA256 passcode login + HMAC-SHA256 session tokens: live editorial counters, 1-click demo purge, submission review (approve & publish or reject with note), invite creation/revocation, direct piece & author CRUD, audit log, and passcode rotation. |

### Vercel + Supabase Architecture

- **Zero-dependency Vercel Node 22 Functions (`api/`):**
  - `GET /api/catalog` (`api/catalog.js`): Queries the isolated `anemoia-api` Supabase Edge Function, applies the auto-retiring demo rule, and serves edge-cached JSON (`s-maxage=15, stale-while-revalidate=60`).
  - `POST /api/community` (`api/community.js`): Same-origin proxy that forwards `x-admin-token` and client IP (`x-forwarded-for`) directly to the isolated Edge Function `/functions/v1/anemoia-api`.
  - `GET /api/health` (`api/health.js`): Verifies runtime status and live `anemoia-api` isolated schema reachability with latency measurement.
- **Hybrid Client (`assets/js/supabase-client.js`):** Calls same-origin `/api/catalog` and `/api/community` when hosted on Vercel, falls back transparently to direct `anemoia-api` when opened on a local static server, and degrades gracefully to `assets/js/data.js` when completely offline.
- **Database Isolation (`Supabase`):** Physically isolated inside dedicated PostgreSQL schema `anemoia` (`authors`, `pieces`, `invites`, `submissions`, `audit_logs`, `admin_config`, `rate_limits`) with least-privilege role `app_anemoia` (`SET LOCAL ROLE app_anemoia`) and strict RLS — zero PostgREST exposure, zero Storage access, and zero cross-access to sibling projects.
- **Headers & Routing (`vercel.json`):** Clean URLs, rewrites (`/archivo`, `/autores`, `/invitacion`, `/admin`), security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`), `X-Robots-Tag: noindex, nofollow` on `/admin`, and `Cache-Control: no-store` on private API endpoints.

### Invitation & Curation Workflow

1. The curator signs into `/admin` and generates a single-use `ANEMOIA-XXXX-XXXX` invitation link with an optional label and expiration window.
2. The invited writer opens `/invitacion?token=ANEMOIA-XXXX-XXXX`, composes or pastes their poem or prose with live stanza preview, adds optional dedication, epigraph, and author note, and submits.
3. The token is atomically marked `used` and the manuscript appears under **Envíos pendientes** in `/admin`.
4. The curator reads the full formatted text and clicks **Aprobar y publicar** (creating/linking the author profile and publishing live immediately) or **Rechazar** with an optional note.

### Auto-Retiring Demo Pattern (*La Freqüencia 2.0*)

Initial sample pieces (`is_demo = true`) illustrate the reading layout without pretending to be real community submissions:

- Published real community pieces (`!piece.is_demo`) **always** appear first.
- Demo slots automatically shrink one-by-one as real pieces are published:
  ```js
  const demoLimit = Math.max(0, 4 - realPieces.length);
  const activePieces = [...realPieces, ...demoPieces.slice(0, demoLimit)];
  ```
- Once **4 or more real pieces** are published—or immediately after clicking **"Retirar textos demo"** (`demos.purge`) in `/admin`—**zero** demo texts, demo authors, or demo notices appear anywhere on the site.

### Local Development

```bash
# Static preview (connects directly to Supabase with offline fallback)
python3 -m http.server 8000
# Open http://localhost:8000

# Full Vercel preview including /api/catalog, /api/community, and /api/health
npx vercel dev
```

Optional environment overrides (see `.env.example`):

- `SUPABASE_URL` — defaults to the project's public Supabase URL.
- `SUPABASE_PUBLISHABLE_KEY` — public publishable key only (never place `service_role` keys in client or Vercel public envs).

### Documentation & Help

- **Full manual (Getting Started → Troubleshooting):** [`docs/DOCUMENTACION.md`](docs/DOCUMENTACION.md)
- **Interactive Help page:** `ayuda.html` *(published on Vercel once imported)*
- **Contact (only official channels):**
  - Open a GitHub Issue: <https://github.com/Lott-Campuzano/anemoia/issues/new>
  - Email: <mailto:lott-campuzano@proton.me> (`lott-campuzano@proton.me`)

---

<a id="español"></a>
## Español

### Propósito editorial

*Anemoia* — nostalgia de los versos que aún no hemos vivido.

Compañera literaria de **Mooral** (arte y diseño) e **Hiperfoco** (fotografía), Anemoia es un archivo comunitario por invitación dedicado a la **poesía, prosa poética, ensayo breve, microcuento, crónica y epístola**. Inspirada en revistas y editoriales impresas independientes (*Acantilado*, *Sexto Piso*, *Faber & Faber*, *Granta*), prescinde de algoritmos y ruido visual para privilegiar la lectura pausada: tipografía literaria óptica (`Newsreader`) junto a metadatos de colofón en `JetBrains Mono`, caja de lectura de `62ch` que respeta fielmente los saltos de verso y estrofa (`white-space: pre-wrap`), y cambio instantáneo entre tema claro **Papel** y tema nocturno **Noche** guardado en `localStorage`.

### Páginas

| Página | Ruta limpia | Función |
| --- | --- | --- |
| `index.html` | `/` | Portada literaria con cabezal editorial, pliego destacado, filtros por forma (`Todas`, `Poesía`, `Prosa poética`, `Ensayo breve`, `Microcuento`), índice del cuaderno y modal de lectura responsivo (enlaces directos `?texto=<slug>`, ajuste `A- / A+` y copiado de enlace). |
| `archivo.html` | `/archivo` | Archivo completo con búsqueda por título, autor, verso o epígrafe, filtro por autor (`?autor=<slug>`) y filtro por las seis formas literarias (`Poesía`, `Prosa poética`, `Ensayo breve`, `Microcuento`, `Crónica`, `Epístola`). |
| `autores.html` | `/autores` | Directorio de poetas y escritores publicados con semblanza, lugar, enlaces verificados y lista de textos que abren directamente el pliego de lectura. |
| `invitacion.html` | `/invitacion` | Portal de entrega por invitación de un solo uso (`?token=ANEMOIA-XXXX-XXXX`). Verifica el código en vivo, ofrece un editor con vista previa impresa en tiempo real y registra el manuscrito en la mesa de curaduría. |
| `admin.html` | `/admin` | Escritorio privado de curaduría (`noindex, nofollow`). Acceso verificado en servidor (PBKDF2-SHA256 + tokens de sesión HMAC-SHA256): métricas vivas, retiro de textos demo en un clic, revisión de envíos pendientes, generación/revocación de invitaciones, gestión completa de textos y autores, registro de auditoría y rotación de clave. |

### Arquitectura Vercel + Supabase

- **Funciones Serverless en Node 22 sin dependencias (`api/`):**
  - `GET /api/catalog` (`api/catalog.js`): Consulta la Edge Function aislada `anemoia-api`, aplica la regla de retiro automático de textos demo y responde con caché perimetral (`s-maxage=15, stale-while-revalidate=60`).
  - `POST /api/community` (`api/community.js`): Proxy en el mismo origen que reenvía `x-admin-token` y la IP del cliente (`x-forwarded-for`) hacia la Edge Function aislada `/functions/v1/anemoia-api`.
  - `GET /api/health` (`api/health.js`): Comprueba la disponibilidad de Vercel y la conectividad real hacia `anemoia-api` con latencia en milisegundos.
- **Cliente híbrido (`assets/js/supabase-client.js`):** Consulta primero `/api/catalog` y `/api/community` cuando corre en Vercel, cambia de forma transparente a `anemoia-api` al abrirse en un servidor estático local y recurre a `assets/js/data.js` si no hay conexión.
- **Aislamiento en base de datos (`Supabase`):** Esquema PostgreSQL dedicado `anemoia` (`authors`, `pieces`, `invites`, `submissions`, `audit_logs`, `admin_config`, `rate_limits`) con rol de privilegio mínimo `app_anemoia` (`SET LOCAL ROLE app_anemoia`) y RLS estricto — sin exposición en `public`, sin acceso a Storage y aislado de proyectos hermanos.

### Flujo de invitación y curaduría

1. En `/admin`, el editor genera una invitación de un solo uso `ANEMOIA-XXXX-XXXX` con etiqueta y vigencia opcional.
2. El autor invitado abre `/invitacion?token=ANEMOIA-XXXX-XXXX`, redacta o pega su texto revisando saltos de verso y estrofas en la vista previa impresa, añade dedicatoria, epígrafe o nota opcional y envía su manuscrito.
3. El código se consume atómicamente y el envío entra a **Envíos pendientes** en `/admin`.
4. El editor lee el texto íntegro y elige **Aprobar y publicar** (creando o vinculando la ficha del autor y publicando al instante) o **Rechazar** con una nota opcional.

### Retiro automático de textos demo (*La Freqüencia 2.0*)

Los cuatro textos demo iniciales (`is_demo = true`) acompañan la apertura del archivo sin suplantar a la comunidad:

- Los textos reales (`!piece.is_demo`) **siempre** aparecen primero.
- Los espacios demo disminuyen automáticamente conforme se publican textos reales (`Math.max(0, 4 - realPieces.length)`).
- Al alcanzarse **4 o más textos reales** —o inmediatamente al pulsar **«Retirar textos demo»** (`demos.purge`) en `/admin`— desaparecen por completo los textos demo, sus autores de muestra y el aviso discreto de portada.

### Ejecución local

```bash
# Vista local estática (conecta directamente con Supabase y cuenta con respaldo offline)
python3 -m http.server 8000
# Abre http://localhost:8000

# Vista completa con funciones /api/* en Vercel
npx vercel dev
```

Licencia [MIT](LICENSE) · 2026 [Lott Campuzano](https://lott-campuzano.vercel.app/).

### Documentación y Ayuda

- **Manual completo (Getting Started → Problemas y soluciones):** [`docs/DOCUMENTACION.md`](docs/DOCUMENTACION.md)
- **Página de ayuda interactiva:** `ayuda.html` *(se publica en Vercel al importar el repositorio)*
- **Contacto (únicos medios oficiales):**
  - Abrir un Issue en GitHub: <https://github.com/Lott-Campuzano/anemoia/issues/new>
  - Correo electrónico: <mailto:lott-campuzano@proton.me> (`lott-campuzano@proton.me`)
