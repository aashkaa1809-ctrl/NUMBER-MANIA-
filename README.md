# NUMBER MANIA — Premium VIP Number Marketplace

A full-stack luxury VIP mobile number marketplace built with a deep black (`#0B0B0B`) & gold (`#D4AF37`) theme, single-URL owner admin dashboard (`/admin`), and support for both **Vercel / Node.js cloud deployment** and **local Windows server execution**.

## Cloud Deployment (GitHub + Vercel + `numbermania.in`)

### 1. Push to GitHub
```bash
git remote add origin https://github.com/<your-username>/number-mania.git
git branch -M main
git push -u origin main
```

### 2. Deploy on Vercel
1. Go to [vercel.com/new](https://vercel.com/new) and import your `number-mania` GitHub repository.
2. Click **Deploy** (Vercel uses `vercel.json` + `api/index.js` + `public/` automatically).
3. For persistent database storage across serverless deployments, attach **Upstash Redis** from Vercel Marketplace (**Storage → Connect Store → Upstash Redis**) or add `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and `SESSION_SECRET` in **Project Settings → Environment Variables**, then redeploy.

### 3. Connect Custom Domain (`numbermania.in`)
1. Open **Vercel Dashboard → Your Project → Settings → Domains**.
2. Add `numbermania.in` (and `www.numbermania.in`).
3. Copy the exact DNS records (`A` record for `@` and `CNAME` for `www`, plus any verification `TXT` record) shown by Vercel into your domain registrar's DNS panel.

## Local Quick Start (Windows)

Double-click `start.bat` or run:
```powershell
.\NumberManiaServer.exe --port=3000
```
Open [http://localhost:3000](http://localhost:3000).

To recompile after editing `server/*.cs`:
```powershell
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

## Owner Admin Portal

- **Single Admin URL**: `/admin`
- **Default Username**: `admin`
- **Default Password**: `NumberMania@2026`
- Change the admin password and WhatsApp/Phone/Email details anytime inside **Admin → Settings**.

## Bulk Import Format (`.csv` or `.xlsx`)

Supported columns (header row):
`mobile_number, category, price, status, operator, featured, collection, description`
