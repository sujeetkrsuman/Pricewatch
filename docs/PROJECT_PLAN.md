# PriceWatch – Project Plan

## Overview

PriceWatch is a full-stack e-commerce price comparison and price history tracking platform built as a B.Tech Computer Science minor project. It helps users make informed purchasing decisions by comparing prices across Amazon India and Flipkart India, tracking historical price movements, and alerting users when prices drop to their target.

---

## Problem Statement

Online shoppers in India often miss price drops on products they want to buy. Prices on platforms like Amazon and Flipkart fluctuate frequently due to flash sales, stock changes, and promotional events. Without a dedicated tool, users must manually check multiple sites repeatedly, wasting time and often missing optimal purchase windows.

---

## Objectives

1. Aggregate product listings from Amazon India and Flipkart India into a unified view.
2. Record and display historical price observations over time.
3. Compare current prices across stores to identify the best deal.
4. Alert users when a product reaches their desired target price.
5. Provide an honest, clearly labeled interface that distinguishes verified live data from historical or sample data.
6. Deliver a demonstrable, well-tested academic project without fabricating data or API results.

---

## Development Phases

### Phase 1 – Project Setup & Documentation ✅
- Create project folder structure
- Write PROJECT_PLAN.md, ARCHITECTURE.md, DATABASE_SCHEMA.md, IMPLEMENTATION_STATUS.md
- Set up root package.json, .gitignore, .env.example

### Phase 2 – Backend Foundation ✅
- Initialize Express server with TypeScript-free ES module setup
- Configure MongoDB connection with Mongoose
- Implement environment configuration and centralized error handling
- Set up CORS, rate limiting, and security middleware

### Phase 3 – Database Models ✅
- User model with bcrypt password hashing
- Product model
- StoreListings model
- PriceHistory model
- TrackedProducts model
- PriceAlerts model
- Notifications model

### Phase 4 – REST API ✅
- Auth routes: register, login, logout, /me
- Product routes: list, search, details, history, compare
- Tracked products routes: CRUD
- Alerts routes: CRUD
- Notifications routes
- Price-check routes
- Data import route (CSV)

### Phase 5 – Business Logic Services ✅
- PriceService: store/retrieve price observations
- AlertService: evaluate target prices, trigger alerts
- SchedulerService: periodic price checks
- StoreProviders: Amazon and Flipkart adapter interfaces
- DemoDataService: seed and reset demo fixtures

### Phase 6 – Frontend Foundation ✅
- React + Vite project with Tailwind CSS
- React Router configuration
- AuthContext and API service layer
- Shared component library (Button, Card, Badge, Modal, Toast)

### Phase 7 – Frontend Pages ✅
- Landing Page
- Authentication pages (Login, Register)
- Main Dashboard
- Product Search
- Product Details with charts
- Price Comparison
- My Tracked Products
- Price Alerts
- Admin Diagnostics

### Phase 8 – Demo Mode & Data Seeding ✅
- Deterministic sample dataset
- Seed script
- Reset script
- Clearly labeled demo records

### Phase 9 – Testing ✅
- Backend unit tests (auth, price logic, alert logic, CSV validation)
- API integration tests (auth routes, product routes, protected routes)

### Phase 10 – Polish & Verification ✅
- Responsive layout review
- Error state handling
- Loading states
- Browser verification

---

## Timeline Estimate

| Phase | Estimated Effort |
|-------|-----------------|
| 1 – Setup | 30 min |
| 2 – Backend Foundation | 2 hours |
| 3 – Database Models | 1 hour |
| 4 – REST API | 3 hours |
| 5 – Business Logic | 2 hours |
| 6 – Frontend Foundation | 2 hours |
| 7 – Frontend Pages | 6 hours |
| 8 – Demo Data | 1 hour |
| 9 – Testing | 2 hours |
| 10 – Polish | 1 hour |

---

## Team & Academic Context

- **Project Type**: B.Tech Computer Science Minor Project
- **Scope**: Individual/small team academic demonstration project
- **Goal**: Demonstrable end-to-end application suitable for academic presentation

---

## Key Constraints

1. **No fabricated data** – All displayed prices must come from the database or be clearly labeled as sample/demo data.
2. **No unauthorized scraping** – Store integrations use official APIs only; providers return `provider_not_configured` when credentials are absent.
3. **Honest limitations** – Historical charts show actual available data ranges; stale data is clearly labeled.
4. **Security basics** – No plaintext passwords, no exposed secrets, validated inputs, protected routes.
5. **Academic scope** – Functionality over enterprise-grade scale. Documented known limitations are acceptable.
