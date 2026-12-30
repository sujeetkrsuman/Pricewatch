# PriceWatch – System Architecture

## High-Level Architecture

```
┌──────────────────────────────────────────────────────────┐
│                     CLIENT (Browser)                     │
│  React + Vite + Tailwind CSS + Recharts + React Router   │
└─────────────────────────────┬────────────────────────────┘
                              │ HTTPS REST API
                              │ (JSON)
┌─────────────────────────────▼────────────────────────────┐
│                  BACKEND SERVER (Node.js)                 │
│                   Express.js REST API                     │
│  ┌─────────────┐ ┌──────────────┐ ┌───────────────────┐  │
│  │ Auth        │ │ Products     │ │ Tracked Products  │  │
│  │ Routes      │ │ Routes       │ │ & Alerts Routes   │  │
│  └──────┬──────┘ └──────┬───────┘ └─────────┬─────────┘  │
│         │               │                   │             │
│  ┌──────▼───────────────▼───────────────────▼──────────┐  │
│  │              Business Logic Services                  │  │
│  │  PriceService │ AlertService │ SchedulerService      │  │
│  └──────┬──────────────────────────────────────────────┘  │
│         │                                                  │
│  ┌──────▼──────────────────────────┐                      │
│  │     Store Provider Layer        │                      │
│  │  AmazonProvider │ FlipkartProvider                     │
│  │  (returns provider_not_configured when no credentials) │
│  └─────────────────────────────────┘                      │
└─────────────────────────────┬────────────────────────────┘
                              │ Mongoose ODM
┌─────────────────────────────▼────────────────────────────┐
│                    MongoDB Database                       │
│  Users │ Products │ StoreListings │ PriceHistory          │
│  TrackedProducts │ PriceAlerts │ Notifications            │
└──────────────────────────────────────────────────────────┘
```

## Component Responsibilities

### Frontend (client/)

| Layer | Technology | Responsibility |
|-------|-----------|----------------|
| Pages | React | Full-page views: Landing, Dashboard, Search, etc. |
| Components | React | Reusable UI: Card, Button, Badge, Chart, Modal |
| Context | React Context | AuthContext: user state, login/logout |
| Services | Axios/Fetch | API calls to backend REST endpoints |
| Hooks | React Hooks | useProducts, useTrackedProducts, useAlerts |
| Charts | Recharts | Historical price line charts |
| Routing | React Router | Client-side navigation and protected routes |

### Backend (server/)

| Layer | Technology | Responsibility |
|-------|-----------|----------------|
| Routes | Express Router | HTTP endpoint definitions |
| Controllers | Express | Request handling, response formatting |
| Services | Node.js | Business logic: price tracking, alerts, scheduling |
| Models | Mongoose | Database schemas and queries |
| Middleware | Express | Auth, rate limiting, validation, error handling |
| Providers | Node.js | Store-specific API adapters |
| Jobs | node-cron | Scheduled price checks |
| Validators | express-validator | Request input validation |

## Data Flow

### User Registration Flow
```
Client → POST /api/auth/register → Validate → Hash Password → Save User → JWT → Response
```

### Product Search Flow
```
Client → GET /api/products/search?q=... → Query MongoDB → Return Listings → Client renders results
```

### Price Check Flow (Automated)
```
Scheduler triggers → Fetch active StoreListings → For each:
  → Call StoreProvider.getCurrentPrice()
  → If provider configured: fetch live price
  → If not configured: skip (log provider_not_configured)
  → Validate price
  → Save PriceHistory record
  → Update StoreListings.currentPrice
  → Evaluate PriceAlerts
  → If alert triggered: create Notification
```

### Manual Price Refresh Flow
```
Client → POST /api/price-check/:listingId → Rate limit check → StoreProvider → Same as above
```

### Historical Import Flow
```
Client → POST /api/import/historical-prices (multipart CSV) → Validate CSV →
  → For each valid row: find/create Product + StoreListing →
  → Upsert PriceHistory (skip duplicates) →
  → Return import summary
```

## Security Architecture

```
Request → Rate Limiter → CORS Check → Auth Middleware (JWT) → Route Handler
                                                     │
                                              Ownership Check
                                              (userId match)
                                                     │
                                              Business Logic
                                                     │
                                              Response (sanitized)
```

### Security Measures

| Measure | Implementation |
|---------|---------------|
| Password storage | bcryptjs with salt rounds = 12 |
| Session | JWT in HTTP-only cookie (7d expiry) |
| CORS | Restricted to CLIENT_URL env variable |
| Rate limiting | express-rate-limit (100 req/15min global; stricter on auth) |
| Input validation | express-validator on all mutation endpoints |
| SQL/NoSQL injection | Mongoose parameterized queries |
| Error responses | Sanitized (no stack traces in production) |
| Admin routes | Separate ADMIN_SECRET check |
| Environment | .env file, never committed |

## Store Provider Architecture

```javascript
// Common interface (duck typing)
interface StoreProvider {
  name: string;
  searchProducts(query: string): Promise<SearchResult[]>;
  getProductDetails(url: string): Promise<ProductDetails>;
  getCurrentPrice(url: string): Promise<PriceResult>;
  validateProductUrl(url: string): boolean;
}

// Status codes returned by providers
'success'                 // Live data retrieved
'provider_not_configured' // API credentials not set
'rate_limited'            // Too many requests
'product_not_found'       // URL does not resolve
'parse_error'             // Unexpected response format
'network_error'           // Connection failure
```

## Scheduling Architecture

```
In-process scheduler (node-cron)
  → Runs every PRICE_CHECK_INTERVAL_MINUTES minutes
  → Queries StoreListings where isActive=true
  → Respects per-listing lock to prevent overlap
  → Bounded exponential backoff on transient failures (max 3 retries)
  → Marks listing stale after PRICE_STALE_THRESHOLD_HOURS

Note: In-process scheduler stops when server stops.
Production recommendation: Use a separate worker process or managed
scheduler (e.g., MongoDB Atlas Triggers, Google Cloud Scheduler).
```

## Deployment Topology

```
Development:
  npm run dev (server, port 5000)
  npm run dev (client, port 5173)
  MongoDB: Atlas or local

Production (recommended):
  Server: Node.js process managed by PM2 or Docker
  Client: Static files served by Nginx or CDN
  Database: MongoDB Atlas M0 (free tier sufficient for demo)
```
