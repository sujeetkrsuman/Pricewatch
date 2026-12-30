# PriceWatch Live Deployment Guide

PriceWatch supports one-link deployment on both **Vercel** and **Render**.

## 1. Free Persistent Database (MongoDB Atlas)
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Network Access**, add `0.0.0.0/0` so Vercel/Render serverless IPs can connect.
3. Copy your connection string (`mongodb+srv://<user>:<password>@...`).

## 2. Deploy on Vercel (Recommended for Instant Link)
1. Go to [Vercel](https://vercel.com) → **Add New…** → **Project**.
2. Import your GitHub repository (`sujeetkrsuman/Pricewatch`).
3. Keep **Framework Preset** as **Other** (Vercel automatically reads `vercel.json` to build `client/dist` and deploy `api/index.js`).
4. Under **Environment Variables**, add:
   - `MONGODB_URI` = your MongoDB Atlas URI
   - `JWT_SECRET` = any random 32+ char string
   - `DEMO_MODE` = `false`
   - Optional live-price keys: `SERPAPI_KEY`, or `AMAZON_ACCESS_KEY`, `AMAZON_SECRET_KEY`, `AMAZON_PARTNER_TAG`
   - Optional email alerts: `EMAIL_ENABLED=true`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`
5. Click **Deploy** — you get your live link (`https://pricewatch-....vercel.app`).

*(Note: Background `node-cron` scheduling does not persist in Vercel serverless functions; manual price checks and URL lookups work live on every request. For continuous 24/7 background cron checks, deploy on Render using `render.yaml`.)*

## 3. Deploy on Render (With 24/7 Background Scheduler)
1. Go to [Render](https://render.com) → **New** → **Blueprint** and select your GitHub repo (`render.yaml`).
2. Add `MONGODB_URI` (and optional API/SMTP keys) in Environment and click **Deploy**.
