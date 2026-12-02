# CVora — Offline-First AI CV Scanner & Recruitment Platform

**CVora** is a responsive, offline-first Next.js web application built for recruitment events and hiring teams to scan physical resumes with a mobile phone or desktop camera, extract structured candidate information locally using browser OCR, review and organize talent pipelines, and export formatted Excel (`.xlsx`) and CSV spreadsheets.

---

## Key Capabilities

- **Mobile & Desktop CV Camera Scanner (`/scan`)**
  - Uses `navigator.mediaDevices.getUserMedia` with rear camera selection, camera switching, flashlight/torch toggle (when supported), and native `<input capture="environment">` fallback.
  - Pure HTML5 Canvas computer vision edge detection, draggable 4-corner perspective cropping, 90° rotation, and document enhancement filters (`Auto Enhance`, `B&W Document`, `Grayscale`, `Original`).
  - Multi-page CV capture and rapid event batch staging.
- **Image & Multi-Page PDF Upload (`/upload`)**
  - Drag-and-drop batch ingestion for `JPG`, `PNG`, `WEBP`, and multi-page `PDF` files (25 MB per-file validation).
  - Extracts embedded PDF text via `pdfjs-dist` and automatically falls back to Tesseract OCR for scanned/image PDFs.
- **Local Browser OCR & Structured Parser**
  - Runs `tesseract.js` locally using bundled WebAssembly, worker, and `eng.traineddata.gz` assets in `public/tesseract/` (zero external AI APIs required).
  - Extracts 15 fields (`Full Name`, `Email`, `Phone`, `Technical Skills`, `Soft Skills`, `Education`, `University`, `Department`, `Experience`, `Projects`, `Certifications`, `LinkedIn`, `GitHub`, `Portfolio`, `Address`), preserves original raw OCR text, never invents missing fields (`"Not Found"`), and highlights uncertain fields for review.
- **Human-in-the-Loop Review Queue (`/review`)**
  - Side-by-side zoomable/rotatable document viewer and structured 15-field form with duplicate email/phone detection and explicit **Save Draft** vs. **Approve & Finalize** actions.
- **Candidate Directory, Details & Pipeline Analytics (`/candidates`, `/candidates/[id]`, `/analytics`, `/history`)**
  - Sequential candidate IDs (`CAND-0001`), search, filtering by status/skill/education/experience/duplicates, sorting, bulk actions, confirmation dialogs, and interactive Recharts analytics.
- **Professional Excel & CSV Export (`/export`)**
  - Generates formatted `.xlsx` workbooks using `exceljs` with all 18 columns, bold headers, frozen top row, Excel auto-filters, serial numbering, status cell styling, and UTF-8 BOM CSV export.
- **Offline Persistence, PWA & Backup (`/settings`)**
  - IndexedDB storage via Dexie.js (`candidates`, `documents`, `scanHistory`, `settings`, `meta`), PWA manifest (`manifest.webmanifest`) and offline Service Worker (`public/sw.js`), custom skills dictionary editor, and full JSON backup export/restore.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4, Radix UI primitives, Lucide Icons
- **Local Storage:** IndexedDB via `dexie` and `dexie-react-hooks`
- **OCR & PDF:** `tesseract.js`, `@tesseract.js-data/eng`, `pdfjs-dist`
- **Spreadsheets & Charts:** `exceljs`, `recharts`
- **Testing:** `vitest`

---

## Installation & Local Development

### Prerequisites

- **Node.js** 20+ and **npm** 10+

### Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Verify local offline worker assets exist in `public/tesseract/` and `public/pdfjs/`:
   - `public/tesseract/worker.min.js`
   - `public/tesseract/eng.traineddata.gz`
   - `public/tesseract/tesseract-core-simd-lstm.wasm(.js)`
   - `public/tesseract/tesseract-core-lstm.wasm(.js)`
   - `public/pdfjs/pdf.worker.min.mjs`

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000`.

> **Mobile Camera Note (HTTPS):** Mobile Chrome and Safari require **HTTPS** (or `localhost`) for live `navigator.mediaDevices.getUserMedia` camera access. When testing from a phone over local Wi-Fi, expose your dev/prod server over HTTPS (for example via a local TLS proxy or tunnel), or use the built-in **Native Camera / File** fallback button on `/scan`.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build the OpenNext bundle for Cloudflare Workers |
| `npm run build:next` | Build standalone Next.js production app (Node.js) |
| `npm run start` | Start production Next.js server |
| `npm run lint` | Run ESLint across the codebase |
| `npm test` | Run Vitest unit and integration tests |
| `npm run cf-build` | Alias for `opennextjs-cloudflare build` |
| `npm run preview` | Build and preview locally on Cloudflare Workers (`workerd`) |
| `npm run deploy` | Deploy the built OpenNext bundle (`opennextjs-cloudflare deploy`) |
| `npm run cf-typegen` | Generate Cloudflare Worker `CloudflareEnv` types |

---

## Deployment

### Cloudflare Workers (OpenNext)

Configuration files:
- `wrangler.jsonc`: Defines Worker name `cvault`, `.open-next/worker.js` entrypoint, static `ASSETS` binding, `nodejs_compat` compatibility flags, and `WORKER_SELF_REFERENCE` bound to `cvault`.
- `open-next.config.ts`: Configures `@opennextjs/cloudflare` with `buildCommand: "npm run build:next"`.

**Cloudflare Workers Builds (Git Integration):**
1. Ensure the Cloudflare Worker name is `cvault` (matching `wrangler.jsonc`).
2. **Build command**: `npm run build` (runs `opennextjs-cloudflare build`)
3. **Deploy command**: `npx opennextjs-cloudflare deploy` (or `npm run deploy`)
4. Store any local development secrets in `.dev.vars` (git-ignored) and production secrets in the Cloudflare Dashboard or via `npx wrangler secret put <KEY>`. CVora does not require any secrets or external database for local-first operation.

**Manual CLI Deployment:**
```bash
npm ci
npm test
npm run build
npm run deploy
```

### Vercel / Managed Hosting

1. Connect the repository to Vercel (or any Node.js hosting provider).
2. Build command: `npm run build:next`
3. Start command: `npm run start`
4. No external database or secret environment variables are required for local-first operation—candidate records and scanned CVs remain private in each user's browser IndexedDB.

### Self-Hosted Production

```bash
npm ci
npm test
npm run build:next
npm run start
```

Serve behind an HTTPS reverse proxy (e.g., Nginx, Caddy, or Cloudflare) so mobile browsers allow live camera scanning and Service Worker offline caching.

