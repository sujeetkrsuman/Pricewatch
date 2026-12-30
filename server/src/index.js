import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { config } from './config/config.js';
import { connectDatabase, getDatabaseStatus, isUsingInMemoryDb, stopDatabase } from './config/database.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { startScheduler } from './services/schedulerService.js';
import { seedDemoData } from './services/demoDataService.js';
import Product from './models/Product.js';

// Routes
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import trackedProductRoutes from './routes/trackedProducts.js';
import alertRoutes from './routes/alerts.js';
import apiRoutes from './routes/api.js';

const app = express();
const isServerless = Boolean(process.env.VERCEL);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(__dirname, '../../client/dist');
const clientIndexHtml = path.join(clientDistDir, 'index.html');

// Trust reverse proxy (Render, Railway, Vercel, Nginx) for rate limiting and secure cookies
app.set('trust proxy', 1);

// ─── Security middleware ──────────────────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: false, // Disabled for inline chart/image flexibility
    crossOriginEmbedderPolicy: false,
  })
);

const allowedOrigins = config.clientUrl
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true, // Allow cookies
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Admin-Secret', 'X-Guest-Id'],
  })
);

// ─── Global rate limiting ────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});
app.use('/api/', globalLimiter);

// Stricter rate limit for auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 20,
  message: { success: false, message: 'Too many authentication attempts. Please wait 15 minutes.' },
});

// ─── Body parsing ────────────────────────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// ─── Health check ─────────────────────────────────────────────────────────── 
app.get('/health', async (req, res) => {
  if (isServerless) {
    await connectDatabase();
  }
  const db = getDatabaseStatus();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    env: config.nodeEnv,
    databaseConnected: db.connected,
  });
});

// Ensure MongoDB connection is ready on serverless cold starts
if (isServerless) {
  app.use('/api', async (req, res, next) => {
    const ok = await connectDatabase();
    if (!ok) {
      return res.status(503).json({
        success: false,
        message: 'Database is not connected. Set MONGODB_URI in your Vercel Environment Variables.',
      });
    }
    next();
  });
}

// ─── API routes ───────────────────────────────────────────────────────────── 
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/tracked-products', trackedProductRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api', apiRoutes);

// ─── Serve built React frontend in standalone production ─────────────────────
if (!isServerless && fs.existsSync(clientIndexHtml)) {
  app.use(express.static(clientDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path === '/health') {
      return next();
    }
    return res.sendFile(clientIndexHtml);
  });
}

// ─── 404 and error handling ───────────────────────────────────────────────── 
app.use(notFound);
app.use(errorHandler);

// ─── Start server (standalone Node process only, skipped on Vercel) ─────────
async function startServer() {
  console.log('\n🔷 PriceWatch Server Starting...');
  console.log(`   Environment: ${config.nodeEnv}`);
  console.log(`   Port: ${config.port}`);
  console.log(`   Demo mode: ${config.demoMode}`);

  // Connect to database (non-blocking – server starts even if DB is unavailable)
  const dbConnected = await connectDatabase();

  // Auto-seed demo data when demo mode is enabled and using an in-memory or empty DB
  if (dbConnected && config.demoMode) {
    const productCount = await Product.countDocuments();
    if (isUsingInMemoryDb() || productCount === 0) {
      const seedResult = await seedDemoData({ quiet: true });
      console.log(
        `🌱 Auto-seeded demo data: ${seedResult.products} products, ${seedResult.historyRecords} price observations (login: ${seedResult.demoEmail} / Demo@12345)`
      );
    }
  }

  // Start price check scheduler if enabled
  startScheduler();

  const server = app.listen(config.port, () => {
    console.log(`\n✅ Server running at http://localhost:${config.port}`);
    console.log(`   Health: http://localhost:${config.port}/health`);
    console.log(`   API:    http://localhost:${config.port}/api`);
    if (config.demoMode) {
      console.log('\n⚡ Demo mode is ON.');
    }
  });

  // Graceful shutdown
  const shutdown = async (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      await stopDatabase();
      console.log('Server closed.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (!isServerless) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
