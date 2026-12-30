# PriceWatch Live Deployment Guide

PriceWatch runs as a single Node.js service in production: Express serves both the `/api/*` backend and the built React app from `client/dist`, giving you one live `https://` URL.

## 1. Free Persistent Database (MongoDB Atlas)
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Network Access**, allow access from anywhere (`0.0.0.0/0`) for cloud hosting.
3. Copy your connection string (`mongodb+srv://<user>:<password>@...`).

## 2. Deploy to Render (One Live Link)
1. Push this repository to **GitHub**.
2. Go to [Render](https://render.com) → **New** → **Blueprint** (or **Web Service**) and select your repository.
3. Render automatically reads `render.yaml` (`npm run build` and `npm start`).
4. In Render **Environment**, set:
   - `MONGODB_URI` = your MongoDB Atlas connection string
   - `CLIENT_URL` = your live Render URL (e.g. `https://pricewatch-xxxx.onrender.com`)
   - Optional live-price keys: `SERPAPI_KEY` (multi-store) and/or `AMAZON_ACCESS_KEY`, `AMAZON_SECRET_KEY`, `AMAZON_PARTNER_TAG`
   - Optional email alerts: `EMAIL_ENABLED=true`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`
5. Click **Deploy** — once complete, your public live link (`https://pricewatch-xxxx.onrender.com`) is ready to share.

## 3. Run Production Mode Locally
```bash
npm run build
npm start
```
Then open `http://localhost:5000`.
