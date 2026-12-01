# Branzia Store: ready-made e-commerce website

A complete online store you can install for any business: a storefront, customer accounts, an admin panel, payments, delivery, WhatsApp and Instagram tools, and an API for a mobile app. Each new customer gets their own installation. Name, logo, colours, payments and delivery rules are all changed from the admin panel, with no code changes.

> **Status:** all 12 phases are built (see the build plan below). To put a shop live, follow **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**. This README is the feature list and the build plan. Features are ported from the Kannan Printers Laravel project and made generic: nothing is tied to one shop or one industry. The database is seeded with **dummy data for a general store** (all kinds of products), not one particular business.

---

## Tech stack

| Part | Tool |
|---|---|
| Framework | **Next.js 16** (App Router) + **React 19** + **TypeScript** |
| Styling and UI | Tailwind CSS 4 with our own small component set (`src/components/ui.tsx`) |
| Database | **PostgreSQL 17** with **Prisma 7** (`@prisma/adapter-pg` driver; models, migrations, seeding) |
| Sign-in | Own database sessions: bcrypt passwords, httpOnly cookies, only token hashes stored. Customers and admins sign in separately. |
| Validation | Zod |
| Payments | Razorpay (online), plus COD, UPI, bank transfer and pay-at-shop |
| Courier | Shiprocket (live rates, booking, labels, tracking), behind a gateway interface so more couriers can be added |
| Emails | Nodemailer (any SMTP server) with branded HTML templates (`src/modules/notifications`) |
| Invoice PDF | `@react-pdf/renderer` |
| Background jobs and schedules | BullMQ + Redis, run by a separate worker process |
| Phone alerts | Firebase Cloud Messaging (FCM) |
| Charts | Recharts |
| Languages | next-intl. English, plus one optional second language. |
| AI assistant | MCP server (`@modelcontextprotocol/sdk`) |
| File storage | Local disk (`storage/uploads`, served by the `/uploads` route) |
| Tests | Vitest (unit) and Playwright (browser) |

**Architecture:** a modular monolith. It's one Next.js app, but each business area (catalog, cart, orders, payments, shipping, social, WhatsApp and so on) lives in its own module under `src/modules`. Only the background worker runs as a second process.

---

## Features

### 1. Storefront (public website)
- **Home page:** hero banner, featured categories, featured products, testimonials, YouTube videos, a trust block and contact details.
- **Shop:** all products or one category, search, price filters, sort (newest, price, popular) and grid/list view.
- **Product page**
  - Photo gallery and variant photos
  - **Variants:** up to 3 options (for example Size, Colour, Material). Each variant has its own SKU, price, MRP, stock, weight and photo.
  - **Custom options** that don't create a new variant: text, long text, date, file upload (one or several files) and add-on choices with an extra price per unit
  - **Quantity discounts:** for example 10+ → 5% off and 50+ → 10% off, shown as a price table
  - **"Frequently bought together"** combos with a ₹ discount when both are in the cart
  - **Ask-for-price products** (`is_quote`): no fixed price, so the customer sends a quote request instead
  - Optional **design / artwork upload**, or "design it for me" with a design fee. Can be switched off per shop.
  - Stock status. Untracked stock means made to order.
- **Quote request form:** category or product, quantity, needed-by date and details
- **About, Contact (with map), Policies** (privacy, terms, refund, shipping) and a **data deletion** page
- **SEO:** page titles and meta tags, Open Graph tags, product and organisation schema (JSON-LD), sitemap.xml and robots.txt
- **Two languages:** a language switch, with second-language fields in the admin panel. Can be turned on or off.
- Works well on phones. A floating WhatsApp button.

### 2. Cart and checkout
- Cart with line summaries, custom-option answers, quantity discounts and combo savings
- An item is removed with a notice if it goes out of stock or becomes unavailable
- **Delivery methods:** store pickup, local delivery and courier, each with its own fee and on/off switch. Free delivery above a set order amount.
- **Live courier rates** by pincode and cart weight (Shiprocket)
- **Coupons:** percent off, fixed amount off, or free delivery. Optional: minimum order, maximum discount, specific categories, first order only, uses per customer, total uses, start and end dates, and public or private codes.
- **Payment methods** (each can be switched on or off)
  - Online with Razorpay, verified by signature and webhook
  - **Cash on Delivery**, with rules: on/off, which delivery methods allow it, minimum and maximum order value, allowed pincodes and a COD fee
  - UPI (pay after confirmation), bank transfer (NEFT/IMPS) and pay at store
- Guest checkout, or checkout while signed in with saved addresses. Optional company name and GSTIN for a GST invoice.
- Ask-for-price items in the cart turn the order into a quote order
- **Order confirmation page,** with a WhatsApp hand-off message to the shop
- Online-payment orders left unpaid are **cancelled automatically** after 60 minutes (adjustable), and their stock is put back

### 3. Customer account
- Sign up, sign in, forgot password and reset password, using email and password. Repeated attempts are rate limited.
- **Dashboard:** recent orders and open actions
- **Orders:** list and details, a status timeline, payment details and courier tracking
- **Proof approval** (optional feature): approve the proof, or ask for changes with a comment
- **Cancel** an order while it's still allowed, **reorder** in one click, and download the **GST invoice PDF**
- **Addresses:** add, delete and set a default
- **Offers:** public coupons the customer can use
- **Profile:** name, phone, company, GSTIN and password

### 4. Admin panel (`/admin`)
- **Dashboard:** today's sales, orders and pending payments, orders by status, a 14-day sales chart, recent orders, top products and latest quotes
- **Orders**
  - Tabs: All, Needs action, Waiting for customer, Processing, Ready / out for delivery, Delivered, Cancelled
  - Order page: items with custom-option answers and uploaded files, customer details, address, payment, timeline and staff notes
  - Actions: **next status** in one click, set any status, **upload a proof**, **mark as paid** (including COD collected), add **notes**, open the **invoice PDF**
  - **Courier:** book a shipment, cancel a booking, print the label and refresh tracking. Updates also arrive automatically from the courier webhook.
  - Stock is taken when an order is placed and put back when it's cancelled
- **Quote requests:** status (new → contacted → quoted → won / lost), quoted amount, notes, and source (website, Instagram or Facebook)
- **Customers:** list, details, order history and lifetime value. Accounts can be switched on or off.
- **Catalog**
  - **Products:** details, photos, variants, pricing and stock, custom options, quantity discounts, combos, tax (HSN code and GST %), and flags (featured, ask for price, needs shipping, available)
  - **Categories:** name, description, image, sort order and active switch, in both languages
  - **Attributes:** reusable custom-option questions (select, text, long text, date or file) attached to many products
- **Coupons:** create and edit with every rule listed above, plus usage counts
- **Home & pages:** home banner, how-it-works steps, story and about page, policies, product-page promises, footer line and WhatsApp chat topics
- **Testimonials:** name, location, message, rating, photo, date, sort order and active switch
- **Settings**
  - **General:** store name and tagline, logo and brand colours, contact numbers, WhatsApp number, email, address, map, GSTIN, store hours, social links, YouTube videos, second language on or off, design fee
  - **Payments:** Razorpay on or off, UPI ID, bank details, pay-at-store, COD rules
  - **Delivery:** methods and fees, free-delivery limit, courier gateway and pickup address
  - **Emails:** each customer email and each shop email can be switched on or off, plus the shop inbox address
  - **Phone alerts:** new order, new message, new quote
  - **Mobile app:** a QR code to sign in to the shop's mobile app
  - **AI assistant:** manage connected AI apps
- **Team**
  - **Admins:** add, edit and switch on or off
  - **Roles and permissions:** a grid of sections × abilities (view / edit / delete). Built-in roles: **Owner** (everything), **Manager** and **Staff**, plus any custom roles. Only Owners can create Owners.
  - Sections: Orders, Quotes, Customers, Catalog, Coupons, Website, Instagram & Facebook, WhatsApp, Settings, AI assistant, Team

### 5. Emails
To customers: welcome, order placed, order update (status or proof), payment received, quote received and password reset.
To the shop: new order, new quote, customer's proof reply and order cancelled.
Every email uses the shop's own branding.

### 6. Instagram and Facebook automation (`/admin/instagram`)
- Connected with tokens from `.env`. Tokens are stored encrypted and **refreshed automatically** before they expire after 60 days.
- **Dashboard,** with a Meta app setup card that lists every URL Meta asks for
- **Posts and reels:** synced every hour, and can be linked to a product
- **Comment automations:** one per post, or one for every post. Each has **keyword rules** plus an **"any comment" fallback**, random public reply variations, a private DM, an optional product link and an optional quote request. There are also once-per-user, priority, draft/active/paused and run-count settings.
- **DM auto replies:** keyword rules, a welcome message, an away message, a **chat menu** and ice breakers. The bot pauses for X hours after staff reply.
- **Comments:** reply, hide or delete, plus **protection** (block words and hide links)
- **Inbox:** two-way chat, the 24-hour messaging window, star, mark done, tags, private notes and an unread count
- **Contacts:** linked to customers, with phone, tags and opt-out
- Keyword matching that tolerates mixed languages and transliteration
- Meta webhooks with signature checks, plus deauthorize and data-deletion callbacks

### 7. WhatsApp broadcasts (`/admin/whatsapp`)
- Uses the WhatsApp Cloud API, connected from `.env`, with phone number status, quality rating and messaging limit tier
- **Contacts:** consent tracking (unknown / opted in / opted out, with source and proof), CSV import (in the background), invalid-number flag and custom fields
- **Groups** for targeting an audience
- **Templates** synced from Meta (status, category, quality)
- **Campaigns:** draft → scheduled → sending → paused → completed / cancelled
  - Audience from groups or contacts, template variables mapped to contact fields, header media
  - Sent in background chunks that respect rate limits, with retries
  - Delivery, read, failure and reply counts for each recipient
  - **Cost estimate** before sending and **actual cost** after, using Meta's pricing and daily spend
- Activity log, and opt-outs handled automatically when contacts reply "STOP"

### 8. Mobile app API (`/api/app/*`)
For the shop owner's mobile app (Expo):
- **QR pairing** sign-in, then a bearer token
- Profile, registering a device for push notifications, sign-out
- Dashboard, orders (list, details, set status, upload proof, mark paid, notes, invoice), quotes, products, customers and channels
- Every endpoint checks the admin's role permissions

### 9. AI assistant (`/mcp/shop`)
- A read-only MCP server so the owner can ask Claude or ChatGPT things like "what are today's orders?" or "which products are low on stock?"
- Tools: shop summary, list and get orders, list quote requests, search products and low stock, WhatsApp campaigns
- Sign-in via OAuth. Only admins whose role has the AI assistant permission can connect.

### 10. Background jobs (worker)
| Job | When |
|---|---|
| Cancel unpaid online orders and restore stock | every 10 min |
| WhatsApp campaign tick (start scheduled campaigns, send due messages) | every minute |
| WhatsApp account, template and spend sync | daily, and spend hourly |
| Meta token refresh | daily |
| Instagram and Facebook post sync | hourly |
| Delete expired OTP and pairing codes | daily |
| Emails, push notifications and CSV imports | queued |

---

## How features are made generic (compared with Kannan Printers)

| Kannan Printers (Laravel) | This project |
|---|---|
| Shop name, address, phone numbers, bank and GST details in code defaults | All in **Settings**. Demo values are dummy data. |
| English + Tamil only | English + **any one second language**, which can be switched off |
| Printing order statuses (Proof sent → Printing) | Generic statuses: **Placed → Confirmed → Processing → Ready / Shipped → Delivered / Cancelled**. "Proof sent / approved" only appears when the **Proof approval** feature is on. |
| Design upload and "design for me" always on | A **feature switch** in Settings, plus a per-product setting |
| 44 printing products | **Dummy catalogue for a general store:** electronics, fashion, home & kitchen, beauty, grocery, books, sports and toys, with variants, custom options, quantity discounts and combos as demo examples |
| Instagram, WhatsApp and AI always present | **Feature switches.** Each module can be hidden for shops that don't use it. |

---

## Project structure
```
src/
├── app/
│   ├── (store)/            storefront pages: home, shop, product, cart, checkout, quote, about, contact, policy
│   │   ├── account/        customer account pages
│   │   └── login, forgot-password, reset-password
│   ├── admin/              admin panel pages
│   ├── api/
│   │   ├── app/            mobile app API
│   │   └── webhooks/       razorpay, courier, meta (instagram, facebook, whatsapp)
│   └── mcp/                AI assistant endpoint
├── modules/                business logic, one folder per area
│   ├── catalog/  cart/  checkout/  orders/  payments/  shipping/  coupons/
│   ├── customers/  quotes/  settings/  team/  emails/  invoices/
│   ├── social/  whatsapp/  push/  insights/  ai/
├── components/             shared UI
├── lib/                    db (prisma), auth, storage, money, i18n helpers
└── worker/                 BullMQ worker and schedules
prisma/
├── schema.prisma
├── migrations/
└── seed/                   dummy demo data
messages/                   translations (en.json + second language)
tests/
├── unit/                   Vitest: business rules
└── e2e/                    Playwright: checkout in the browser
docs/DEPLOYMENT.md          putting a shop live, updates, backups
ecosystem.config.cjs        PM2: website + worker
```

---

## Setup

**You need:** Node.js 20+, PostgreSQL 15+ (tested on 17) and Redis (for background jobs).

**Local PostgreSQL on Windows** (once per machine):
```powershell
winget install PostgreSQL.PostgreSQL.17      # set a password for the "postgres" superuser
psql -U postgres -h localhost -c "CREATE USER branzia WITH PASSWORD 'choose-one' CREATEDB;" -c "CREATE DATABASE branzia_store OWNER branzia;"
```
`CREATEDB` lets `npm run db:migrate` create its temporary shadow database. Admin searches use `like()` from `src/lib/search.ts`, because PostgreSQL compares text case-sensitively.

```bash
npm install
cp .env.example .env          # fill in DATABASE_URL and the other values below
npm run db:deploy             # create the tables
npm run db:seed:demo          # first Owner admin + demo catalogue (npm run db:seed = empty store)
npm run dev                   # website: http://localhost:3000, admin: /admin
npm run worker                # background jobs, in a second terminal
```

### Demo admin login (local demo database only)
| | |
|---|---|
| Admin panel | http://localhost:3000/admin |
| Email | `admin@example.com` |
| Password | `aJEczy%Ce5n5NU` |

| Demo customer (storefront `/login`) | `priya1@example.com` / `demo12345` |

> This is the login the seed created for the local demo database. Every new installation gets its **own** random password, printed when you run the seed. Never use this password on a live customer site.

Production: see **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** (server setup, PM2 with `ecosystem.config.cjs`, nginx and HTTPS, webhooks, go-live checklist, updates, backups, several shops on one server, Vercel demo). In short:
```bash
npm run build                                   # applies migrations, then builds
SHOP=acme PORT=3001 pm2 start ecosystem.config.cjs   # website + worker
```

### Environment variables (`.env`)
```dotenv
APP_URL=http://localhost:3000
DATABASE_URL="postgresql://user:password@localhost:5432/branzia_store?schema=public"
REDIS_URL="redis://localhost:6379"
AUTH_SECRET=                         # long random string

# First admin (used by the seed only, and must be changed after first login)
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=                      # if left blank, a random password is printed by the seed

# Mail (SMTP)
MAIL_HOST=  MAIL_PORT=587  MAIL_USER=  MAIL_PASSWORD=  MAIL_FROM=

# Razorpay
RAZORPAY_KEY_ID=  RAZORPAY_KEY_SECRET=  RAZORPAY_WEBHOOK_SECRET=

# Courier (Shiprocket). Leave SHIPPING_DRIVER blank to use only the flat delivery fees.
SHIPPING_DRIVER=shiprocket
SHIPROCKET_EMAIL=  SHIPROCKET_PASSWORD=  SHIPROCKET_PICKUP_LOCATION=Primary  SHIPROCKET_CHANNEL_ID=  SHIPROCKET_WEBHOOK_TOKEN=

# Instagram / Facebook
INSTAGRAM_ACCOUNT_ID=  INSTAGRAM_ACCESS_TOKEN=  INSTAGRAM_APP_SECRET=
META_WEBHOOK_VERIFY_TOKEN=
FACEBOOK_PAGE_ID=  FACEBOOK_PAGE_ACCESS_TOKEN=  FACEBOOK_APP_SECRET=

# WhatsApp Cloud API
WHATSAPP_WABA_ID=  WHATSAPP_PHONE_NUMBER_ID=  WHATSAPP_ACCESS_TOKEN=  WHATSAPP_APP_SECRET=

# Push notifications (Firebase service account JSON path)
FCM_CREDENTIALS_PATH=
```

Every variable, including the optional ones, is described in [docs/DEPLOYMENT.md § Environment variables](docs/DEPLOYMENT.md#11-environment-variables).

> **Never copy one customer's `.env` to another installation.** It holds that shop's payment, mail and social media keys.

### Webhook URLs
| Service | URL |
|---|---|
| Razorpay | `{APP_URL}/api/webhooks/razorpay` |
| Courier | `{APP_URL}/api/webhooks/courier` |
| Instagram | `{APP_URL}/api/webhooks/meta/instagram` |
| Facebook | `{APP_URL}/api/webhooks/meta/facebook` |
| WhatsApp | `{APP_URL}/api/webhooks/meta/whatsapp` |

---

## Setting up a store for a new customer
1. Create a new database and a `.env` with the customer's keys.
2. Run `npx prisma migrate deploy`. Then either run `npx prisma db seed -- --demo` to include the demo catalogue, or run `npx prisma db seed` for an empty store.
3. Sign in at `/admin`, change the admin password, and fill in **Settings → General** (name, logo, colours, contact details).
4. Set up payments, delivery and emails, and switch off any features the customer doesn't need.
5. Add their products, or replace the demo products.
6. Point the domain, set up HTTPS, and start the website and the worker.

The full step-by-step version, with commands, is [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Build plan
- [x] **Phase 1, foundation:** Prisma schema (all 41 tables), settings, admin sign-in, roles and permissions, admin layout, profile, dummy seed data
- [x] **Phase 2, catalog:** categories, attributes, products, variants, custom options, quantity discounts, combos, photo upload
- [x] **Phase 3, storefront:** home, shop, product, quote, about, contact, policies, SEO, second language (plus the cart table and add-to-cart)
- [x] **Phase 4, cart and checkout:** cart, delivery methods, coupons, COD rules, Razorpay (pay page, signature check, webhook), UPI, bank and pay-at-store, confirmation page with WhatsApp hand-off. Live courier rates come in Phase 8; the 10-minute unpaid-order sweep runs in the Phase 7 worker (an expired order is also cancelled when its pay page is opened).
- [x] **Phase 5, customer account:** sign up, sign in, forgot / reset password (rate limited), dashboard, orders with tracker, proof approval, cancel, reorder, GST invoice PDF, addresses, offers, profile. The reset email goes through SMTP from `.env` (without `MAIL_HOST` it is printed to the server console in development); the other emails come in Phase 7.
- [x] **Phase 6, order management:** admin orders (tabs, filters, search, bulk status), order page (next status, any status, proof upload, record payment / COD collected, shop notes, invoice PDF), dashboard, quote requests (add / edit / delete), customers (list, details, edit, block), coupons, testimonials. Proofs are kept in private storage and served only to admins and the order's customer. Courier buttons come in Phase 8.
- [x] **Phase 7, emails and alerts:** all customer and shop emails (each switchable, invoice PDF attached to the order email, "Send test email" button), phone alerts through Firebase, the notification bell in the admin panel, and the background worker (`npm run worker`) with the unpaid-order sweep and daily clean-up. With `REDIS_URL` the website queues emails and alerts for the worker (BullMQ); without Redis it sends them itself right after the response, and the worker runs the schedules on timers. `npm run worker -- --once` runs every schedule once and exits.
- [x] **Phase 8, courier:** gateway interface with a Shiprocket driver (`src/modules/shipping`): live courier rates by pincode and parcel weight at checkout (cached for an hour, flat fee as fallback, unserviceable pincodes blocked), Admin → Shipping gateway list, and on the order page Book courier (parcel size + courier choice with prices), Shipping label, Update tracking and Cancel booking. Cancelling an order cancels its pickup. Tracking arrives by webhook and the worker re-checks open parcels every 2 hours; a delivered parcel marks the order Delivered (and COD collected).
- [x] **Phase 9, Instagram and Facebook:** channels from `.env` (token stored encrypted, refreshed by the worker), Meta webhooks with signature checks plus deauthorize and data-deletion callbacks, and Admin → Instagram & Facebook: Dashboard (channel status, 7-day stats, latest posts, recent activity, Meta app setup URLs), Posts & Reels, Inbox (24-hour window, star, done, tags, private note, phone link to a website customer, send a product card, pause the bot), Comments (reply, hide, restore, delete, mark done, Comment Protection blocklist), Contacts, All Automations, Comment Automations with the step-by-step builder and phone preview, DM Auto Reply with its builder, and Chat Menu (welcome message, menu buttons, Instagram ice breakers). The demo seed adds a demo Instagram account (`demo-token`: every Meta call succeeds locally without a Meta app) with posts, chats, comments and automations. Also added: newsletter sign-up with unsubscribe links and Admin → Newsletter with CSV export.
- [x] **Phase 10, WhatsApp broadcasts:** WhatsApp Cloud API number from `.env` (`src/modules/whatsapp`), Admin → WhatsApp: Dashboard (number quality, daily limit, delivery and spend stats, broadcasts needing attention), Broadcasts (create / edit with live message preview, audience and cost estimate; send now or schedule; pause, resume, cancel, duplicate; progress, delivery, read, reply and cost per recipient), Contacts (consent with proof, groups, extra fields, CSV and website-customer import, bulk add to group / opt in / opt out), Groups, Templates (synced from Meta, preview) and Activity. The worker sends due messages every minute (rate-limited, retries, pauses on account or template problems, respects the daily messaging limit and skips anyone who got the same template within 24 hours); "Send now" starts sending straight away. Webhooks update delivery, read and failure status and actual cost, and STOP / START replies change consent. Per-message prices and GST are in `src/modules/whatsapp/config.ts` (or `WHATSAPP_RATE_*` in `.env`). The demo seed adds a demo number (`demo-token`) with templates, contacts and broadcasts.
- [x] **Phase 11, mobile app API and AI assistant:** `/api/app/*` for the shop owner's mobile app (`src/modules/mobile`): QR pairing from Settings → Mobile app, bearer tokens, profile, push device registration, dashboard, orders (status, proof upload, mark paid, notes, signed invoice and proof links), quotes, products, customers and channels, each checked against the admin's role. AI assistant at `/mcp/shop` (`src/modules/ai`): a read-only MCP server for Claude and ChatGPT with its own OAuth 2.1 sign-in (dynamic client registration, PKCE, approval page for admins with the AI assistant permission) and Settings → AI assistant to see and remove connected apps.
- [x] **Phase 12, tests and deployment guide:** Vitest unit tests (`tests/unit`) and Playwright browser tests of the checkout (`tests/e2e`), a GitHub Actions workflow running both (`.github/workflows/test.yml`), PM2 config (`ecosystem.config.cjs`) and the deployment guide (`docs/DEPLOYMENT.md`).

---

## Tests
```bash
npm test             # unit tests (Vitest), no database needed
npm run test:watch   # the same, re-running on every change
npm run test:e2e     # browser tests (Playwright) of the checkout
```

**Unit tests** (`tests/unit`) cover the business rules: prices, quantity discounts and custom-option add-ons, coupons (every rule, with the database stubbed), Cash on Delivery rules, the order status flow, Razorpay and mobile-app link signatures, token encryption, role permissions, automation keyword matching and WhatsApp template rendering.

**Browser tests** (`tests/e2e`) run on a desktop and a phone screen: a guest orders for store pickup and pays at the shop; a guest orders by courier with the `FLAT100` coupon and Cash on Delivery; a checkout with missing details is refused; an empty cart can't be checked out. They need a database seeded with the demo catalogue and a built site:

```bash
npm run db:seed:demo                 # once
npx playwright install chromium      # once (or set E2E_BROWSER_CHANNEL=chrome to use installed Chrome)
npm run build
npm run test:e2e                     # starts the site on port 3100 for the run
E2E_BASE_URL=http://localhost:3000 npm run test:e2e    # or test a site that is already running
```

The tests place real orders as "E2E Test Shopper" (phone numbers `90000001xx`) and delete them, with their guest accounts, when the run ends (`E2E_KEEP_ORDERS=1` keeps them). Run them against a local or staging database, never a live shop.
