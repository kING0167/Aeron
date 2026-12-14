# AERON — Free Cloud Deployment Guide (₱0/month)

This guide deploys **AERON** online 24/7 for **₱0/month** using:
- **Supabase** — Free PostgreSQL database + Free 1 GB Storage (for product photos, QR codes, stall photo, and payment proofs)
- **Render** — Free Docker Web Service (Laravel 12 API)
- **Cloudflare Pages** — Free global CDN with HTTPS (Storefront + Admin & POS)
- **Google Gemini API (Free Tier)** — AI Business Assistant (`gemini-3.5-flash-lite`)
- **Semaphore** — Pay-per-SMS only

---

## Step 1: Push Your Code to a Private GitHub Repo

1. Create a **Private** repository on https://github.com/new (e.g., `aeron-vape-system`).
2. Push your local repo:
   ```powershell
   cd C:\Users\kings\Projects\vape-system
   git remote add origin https://github.com/<YOUR-USERNAME>/aeron-vape-system.git
   git push -u origin main
   ```
   *(Your `.env` file is strictly gitignored — no API keys or secrets are ever pushed to GitHub.)*

---

## Step 2: Set Up Supabase (Free PostgreSQL + Image Storage)

1. Sign in to https://supabase.com → **New Project** (Region: **Singapore** for fastest latency to Baguio).
2. Save your **Database Password**.
3. Open **Project Settings → Database → Connection string (Session Pooler / URI)** and note:
   - `DB_HOST` (e.g., `aws-0-ap-southeast-1.pooler.supabase.com`)
   - `DB_PORT` (`5432` or `6543`)
   - `DB_DATABASE` (`postgres`)
   - `DB_USERNAME` (e.g., `postgres.<project-ref>`)
   - `DB_PASSWORD`
4. Open **Storage → New Bucket**:
   - Name: `aeron-uploads`
   - Toggle **Public bucket = ON** → Create.
5. Open **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **`service_role` secret key** (`SUPABASE_SERVICE_KEY`)

---

## Step 3: Deploy the Laravel Backend on Render (Free Docker)

1. Sign in to https://render.com → **New + → Blueprint** (or **Web Service** pointing to your GitHub repo).
   - If using **Web Service**:
     - **Root Directory:** `backend`
     - **Runtime:** `Docker`
     - **Plan:** `Free`
     - **Health Check Path:** `/api/v1/health`
2. Add these **Environment Variables** in Render:
   - `APP_NAME` = `AERON`
   - `APP_ENV` = `production`
   - `APP_DEBUG` = `false`
   - `APP_KEY` = *(generate via `php artisan key:generate --show` or Render's Generate button)*
   - `APP_URL` = `https://<your-render-service>.onrender.com`
   - `LOG_CHANNEL` = `stderr`
   - `DB_CONNECTION` = `pgsql`
   - `DB_HOST` = *(from Supabase)*
   - `DB_PORT` = *(from Supabase, e.g. `5432`)*
   - `DB_DATABASE` = `postgres`
   - `DB_USERNAME` = *(from Supabase)*
   - `DB_PASSWORD` = *(from Supabase)*
   - `DB_SSLMODE` = `require`
   - `QUEUE_CONNECTION` = `sync`
   - `SESSION_DRIVER` = `array`
   - `CACHE_STORE` = `database`
   - `AI_PROVIDER` = `gemini`
   - `GEMINI_API_KEY` = *(your Free Tier Gemini key from Google AI Studio)*
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
   - `SEMAPHORE_API_KEY` = *(your active Semaphore key — swap anytime later!)*
   - `SEMAPHORE_SENDER_NAME` = *(e.g. `ReportGreen` now, then your approved AERON sender name later)*
   - `SUPABASE_URL` = *(from Supabase)*
   - `SUPABASE_SERVICE_KEY` = *(from Supabase)*
   - `SUPABASE_STORAGE_BUCKET` = `aeron-uploads`
   - `FRONTEND_STOREFRONT_URL` = `https://<your-storefront>.pages.dev` *(update after Step 4)*
   - `FRONTEND_ADMIN_URL` = `https://<your-admin>.pages.dev` *(update after Step 4)*
3. Click **Deploy**. On boot, `entrypoint.sh` automatically runs migrations and seeds roles + both admin accounts.
4. Confirm `https://<your-render-service>.onrender.com/api/v1/health` returns `{"status":"ok",...}`.

---

## Step 4: Deploy Storefront & Admin on Cloudflare Pages (Free)

Create **2 Pages projects** on https://dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** (using the same GitHub repo):

### Project A: AERON Storefront
- **Root directory:** `frontend`
- **Build command:** `npm ci && npm run build:pages:storefront`
- **Build output directory:** `dist/storefront/browser`
- **Environment variables:**
  - `NODE_VERSION` = `20`
  - `API_BASE_URL` = `https://<your-render-service>.onrender.com/api/v1`

### Project B: AERON Admin & POS
- **Root directory:** `frontend`
- **Build command:** `npm ci && npm run build:pages:admin`
- **Build output directory:** `dist/admin/browser`
- **Environment variables:**
  - `NODE_VERSION` = `20`
  - `API_BASE_URL` = `https://<your-render-service>.onrender.com/api/v1`
  - `STOREFRONT_URL` = `https://<your-storefront>.pages.dev`

---

## Step 5: Final 2-Minute Setup After Deploy

1. Copy your live Cloudflare Pages URLs back into Render's `FRONTEND_STOREFRONT_URL` and `FRONTEND_ADMIN_URL` environment variables (and redeploy/restart Render).
2. Log in to your live **Admin & POS** (`https://<your-admin>.pages.dev`):
   - Go to **Settings**:
     - Set **Storefront Website URL** to `https://<your-storefront>.pages.dev` (so SMS tracking links and AI Assistant use your real live link!).
     - Upload your **GCash QR** and **Bank Transfer QR** (stored permanently in Supabase Storage).
     - Click **Save Settings**.
   - Add your products/stock in **Catalog** & **Inventory**.
3. Later, when your AERON Semaphore sender name is approved, simply update `SEMAPHORE_API_KEY` and `SEMAPHORE_SENDER_NAME` in Render's **Environment** tab — zero code changes needed!

---

## Upgrading Later (~₱250–₱300/month)
When Baguio sales grow and you want zero sleep/cold-start on the API:
- Deploy the exact same `backend/Dockerfile` to a small **2–4 GB VPS** (Hetzner / Hostinger / Vultr ~₱250–₱300/mo), point `API_BASE_URL` on Cloudflare Pages to your VPS domain, and keep **Cloudflare Pages (₱0)** + **Gemini Free Tier (₱0)** + **Supabase (₱0)**!
