# Deployment guide

How to put a Branzia Store live for a customer, keep it running, update it and back it up.

Every shop is its **own installation**: its own folder, `.env`, PostgreSQL database and domain. One server can hold several shops side by side (see [Several shops on one server](#several-shops-on-one-server)).

**Contents**
1. [Where to host](#1-where-to-host)
2. [Server setup (once per server)](#2-server-setup-once-per-server)
3. [Install a shop](#3-install-a-shop)
4. [Web server and HTTPS (nginx)](#4-web-server-and-https-nginx)
5. [Connect payments, courier and Meta](#5-connect-payments-courier-and-meta)
6. [Go-live checklist](#6-go-live-checklist)
7. [Updating a shop](#7-updating-a-shop)
8. [Backups and restore](#8-backups-and-restore)
9. [Several shops on one server](#several-shops-on-one-server)
10. [Vercel (public demo only)](#10-vercel-public-demo-only)
11. [Environment variables](#11-environment-variables)
12. [Troubleshooting](#12-troubleshooting)

---

## 1. Where to host

| | **VPS** (recommended for customer shops) | **Vercel** (public demo) |
|---|---|---|
| Website | ✅ | ✅ |
| Background worker (unpaid-order sweep, WhatsApp sending, Instagram sync, token refresh, courier tracking) | ✅ runs under PM2 | ❌ no long-running process |
| Uploaded files (product photos, proofs, design files) | ✅ kept on disk in `storage/uploads` | ❌ lost on every deploy |
| Cost | from about ₹500/month (2 GB RAM) | free tier |

Use a VPS (any Ubuntu 24.04 server: Hostinger, DigitalOcean, AWS Lightsail, Hetzner…) for every real shop. **Minimum:** 2 GB RAM, 1 vCPU, 25 GB disk for one or two shops. Add 1 GB RAM per extra shop.

---

## 2. Server setup (once per server)

Log in as root (or a sudo user) on a fresh Ubuntu 24.04 server.

```bash
# System updates and basic tools
apt update && apt upgrade -y
apt install -y git curl ufw nginx certbot python3-certbot-nginx

# Firewall: only SSH and the website
ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw --force enable

# Node.js 22 LTS (Next.js 16 needs 20.9 or newer)
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
npm install -g pm2

# PostgreSQL 17
install -d /usr/share/postgresql-common/pgdg
curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt noble-pgdg main" > /etc/apt/sources.list.d/pgdg.list
apt update && apt install -y postgresql-17

# Redis (queues emails and alerts for the worker)
apt install -y redis-server
systemctl enable --now redis-server

# A user that runs the shops (never run them as root)
adduser --disabled-password --gecos "" shops
```

PostgreSQL and Redis only listen on `localhost` by default. Keep it that way.

---

## 3. Install a shop

The examples use a shop called **acme** at **acme.in** on port **3001**. Change all three for each customer.

### 3.1 Database

```bash
sudo -u postgres psql -c "CREATE USER acme WITH PASSWORD 'a-long-random-password';"
sudo -u postgres psql -c "CREATE DATABASE acme_store OWNER acme;"
```

Generate passwords with `openssl rand -base64 24 | tr -d '/+='`.

### 3.2 Code

```bash
sudo -iu shops
git clone <repository-url> ~/acme
cd ~/acme
npm ci
```

### 3.3 `.env`

```bash
cp .env.example .env
nano .env
```

The minimum for a working shop:

```dotenv
APP_URL=https://acme.in
DATABASE_URL="postgresql://acme:a-long-random-password@localhost:5432/acme_store?schema=public"
REDIS_URL="redis://localhost:6379/1"      # a different number (0–15) for each shop on the server
AUTH_SECRET=                               # node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
ADMIN_EMAIL=owner@acme.in
ADMIN_PASSWORD=                            # blank = a random one is printed by the seed

MAIL_HOST=smtp.zoho.in
MAIL_PORT=587
MAIL_USER=orders@acme.in
MAIL_PASSWORD=
MAIL_FROM="Acme <orders@acme.in>"
```

Then add the payment, courier, Instagram and WhatsApp keys the customer uses ([section 11](#11-environment-variables) lists every variable). Lock the file down:

```bash
chmod 600 .env
```

> **Never copy one customer's `.env` to another shop.** It holds that shop's payment, mail and social media keys. `AUTH_SECRET` must be unique per shop and must **not change** later: it signs sessions and encrypts the stored Instagram / WhatsApp tokens.

### 3.4 Tables, first admin and build

```bash
npm run db:deploy        # create the tables
npm run db:seed          # roles + first Owner admin (empty shop)
# or: npm run db:seed:demo    the same plus the demo catalogue, orders and customers
npm run build            # runs migrations again (safe) and builds the site
```

Write down the admin password the seed prints if `ADMIN_PASSWORD` was blank.

### 3.5 Start it with PM2

```bash
SHOP=acme PORT=3001 pm2 start ecosystem.config.cjs
pm2 save
```

This starts two processes, `acme-web` (the website on port 3001) and `acme-worker` (background jobs). Make PM2 start them after a reboot (once per server, as root):

```bash
pm2 startup systemd -u shops --hp /home/shops    # run the command it prints
```

Check: `pm2 status`, `pm2 logs acme-web`, `pm2 logs acme-worker`. The worker log should list its schedules within a few seconds.

> Run **one** `acme-web` process per shop (no PM2 cluster mode). Sign-in rate limits are kept in memory per process.

---

## 4. Web server and HTTPS (nginx)

Point the customer's domain (`acme.in` and `www.acme.in`) to the server's IP with an **A record** first.

Create `/etc/nginx/sites-available/acme`:

```nginx
server {
    listen 80;
    server_name acme.in www.acme.in;

    # product photos and design files are uploaded through the site (limit is 10 MB in next.config.ts)
    client_max_body_size 12m;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;    # invoice PDFs, CSV imports
    }
}
```

```bash
ln -s /etc/nginx/sites-available/acme /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d acme.in -d www.acme.in --redirect -m you@branzia.com --agree-tos -n
```

Certbot adds HTTPS and renews it automatically. Open `https://acme.in` and `https://acme.in/admin`.

---

## 5. Connect payments, courier and Meta

Every webhook URL below uses the shop's `APP_URL`. The same list is shown in the admin panel where each service is set up.

| Service | Where | URL | Secret in `.env` |
|---|---|---|---|
| **Razorpay** | Dashboard → Settings → Webhooks. Events: `payment.captured`, `order.paid` | `https://acme.in/api/webhooks/razorpay` | `RAZORPAY_WEBHOOK_SECRET` |
| **Shiprocket** | Settings → API → Webhooks (token goes in the `x-api-key` box) | `https://acme.in/api/webhooks/courier` | `SHIPROCKET_WEBHOOK_TOKEN` |
| **Instagram** | Meta app → Webhooks → Instagram | `https://acme.in/api/webhooks/meta/instagram` | `META_WEBHOOK_VERIFY_TOKEN`, `INSTAGRAM_APP_SECRET` |
| **Facebook Page** | Meta app → Webhooks → Page | `https://acme.in/api/webhooks/meta/facebook` | `META_WEBHOOK_VERIFY_TOKEN`, `FACEBOOK_APP_SECRET` |
| **WhatsApp** | Meta app → WhatsApp → Configuration | `https://acme.in/api/webhooks/meta/whatsapp` | `META_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` |
| Meta deauthorize / data deletion | Meta app → Settings → Basic | `https://acme.in/api/meta/instagram/deauthorize`, `…/data-deletion` | — |

After changing `.env`, restart both processes: `pm2 restart acme-web acme-worker`.

Then switch each one on in the admin panel: **Settings → Payments** (Razorpay, COD rules, UPI, bank), **Settings → Delivery** (methods, fees, courier), **Instagram & Facebook** and **WhatsApp** dashboards (they show whether the connection works).

**Phone alerts (optional):** put the Firebase service-account JSON file outside the project (for example `/home/shops/secrets/acme-firebase.json`, `chmod 600`) and set `FCM_CREDENTIALS_PATH` to it.

---

## 6. Go-live checklist

- [ ] `https://` works on the domain and `www`, and `APP_URL` matches it exactly
- [ ] Signed in at `/admin`, **changed the admin password**, added the shop's staff under **Team**
- [ ] **Settings → General:** name, logo, colours, phone, WhatsApp, address, GSTIN, store hours
- [ ] `src/modules/storefront/site-content.ts`: banner, about, policies (privacy, terms, refund, shipping) written for this shop, then rebuilt
- [ ] Demo products replaced (or the shop was seeded without the demo)
- [ ] **Settings → Emails:** "Send test email" arrives (check spam; set SPF/DKIM for the mail domain)
- [ ] Razorpay in **live** mode: one real ₹1 test order paid, then refunded from Razorpay
- [ ] One COD or pay-at-shop order placed and moved through every status in the admin panel
- [ ] `pm2 logs acme-worker` shows the schedules running
- [ ] Features the customer doesn't use are switched off (proofs, quotes, design upload, Instagram, WhatsApp)
- [ ] Daily backup set up ([section 8](#8-backups-and-restore)) and one restore tried
- [ ] Run the browser tests against a **staging copy** if the checkout was customised: `E2E_BASE_URL=https://staging.acme.in npm run test:e2e` (they place and then delete test orders, so never point them at the live database)

---

## 7. Updating a shop

```bash
sudo -iu shops
cd ~/acme
git pull
npm ci
npm run build              # applies new database migrations, then builds
pm2 reload acme-web        # no downtime
pm2 restart acme-worker
```

Before a big update, take a backup first (`~/bin/backup-shop.sh acme`, below). If the build fails, the running site is not touched: fix the problem and build again.

Customised a shop's design in code? Keep each customer on their own git branch and merge `main` into it when updating.

---

## 8. Backups and restore

Two things hold a shop's data: the **PostgreSQL database** and the **`storage/uploads`** folder (product photos, design uploads, private proofs). Back up both.

`/home/shops/bin/backup-shop.sh`:

```bash
#!/usr/bin/env bash
# Usage: backup-shop.sh <shop>   e.g. backup-shop.sh acme
set -euo pipefail
SHOP="$1"
DIR="/home/shops/backups/$SHOP"
STAMP="$(date +%F-%H%M)"
mkdir -p "$DIR"

# DATABASE_URL from the shop's .env, without Prisma's ?schema= option
URL="$(grep -E '^DATABASE_URL=' "/home/shops/$SHOP/.env" | cut -d= -f2- | tr -d '"' | sed 's/?schema=.*//')"

pg_dump --format=custom --no-owner "$URL" > "$DIR/db-$STAMP.dump"
tar -czf "$DIR/uploads-$STAMP.tar.gz" -C "/home/shops/$SHOP" storage/uploads

# keep 14 days
find "$DIR" -type f -mtime +14 -delete
```

```bash
chmod +x ~/bin/backup-shop.sh
crontab -e
# every night at 02:30
30 2 * * * /home/shops/bin/backup-shop.sh acme >> /home/shops/backups/backup.log 2>&1
```

Copy the backups off the server too (rclone to Google Drive / S3 / Backblaze, or the hosting company's snapshots). A backup that only lives on the same server is lost with it.

**Restore:**

```bash
pm2 stop acme-web acme-worker
pg_restore --clean --if-exists --no-owner -d "postgresql://acme:…@localhost:5432/acme_store" db-2026-12-01-0230.dump
tar -xzf uploads-2026-12-01-0230.tar.gz -C /home/shops/acme
pm2 start acme-web acme-worker
```

---

## Several shops on one server

Repeat [section 3](#3-install-a-shop) and [section 4](#4-web-server-and-https-nginx) for each customer, changing:

| | Shop 1 | Shop 2 |
|---|---|---|
| Folder | `~/acme` | `~/zenith` |
| Database and user | `acme_store` / `acme` | `zenith_store` / `zenith` |
| Port (`PORT`, nginx `proxy_pass`) | 3001 | 3002 |
| Redis database (`REDIS_URL` …`/N`) | `/1` | `/2` |
| PM2 names (`SHOP`) | `acme-web`, `acme-worker` | `zenith-web`, `zenith-worker` |
| `AUTH_SECRET`, admin password, all API keys | own | own |

Keep a short list of shop → port → Redis number on the server (for example `~/SHOPS.md`) so numbers are never reused.

---

## 10. Vercel (public demo only)

The public demo runs on Vercel with a Prisma Postgres database. It is fine for showing the product, **not for a real shop** (no worker, uploads are not kept, see [section 1](#1-where-to-host)).

1. Import the repository in Vercel (framework: Next.js; the default build command `npm run build` is right).
2. **Storage → Prisma Postgres → Create**, connect it to the project with the environment variable prefix **`DEMO`**. That creates `DEMO_DATABASE_URL` (used for migrations) and `DEMO_DATABASE_URL_POOLED` (used by the site).
3. Environment variables:
   - `AUTH_SECRET`: a long random string
   - `APP_URL`: the Vercel URL, e.g. `https://branzia-store.vercel.app`
   - `SEED_ON_BUILD=demo`: the build creates the tables and seeds the demo catalogue (it is skipped once products exist, so redeploys are safe)
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`: the demo admin. With `SEED_ON_BUILD=demo` the admin sign-in form is filled in for visitors and that account's password and access are locked. The storefront sign-in is filled in with the demo customer.
4. Deploy.

Without the worker, unpaid online orders are cancelled when their pay page is opened, emails are sent straight after each request, and scheduled WhatsApp broadcasts don't start on their own.

---

## 11. Environment variables

✅ = required for every shop. Everything else is only needed when the shop uses that feature.

### Core
| Variable | | What it is |
|---|---|---|
| `APP_URL` | ✅ | The shop's address with `https://`, no trailing slash. Used in emails, webhooks, invoice links and AI assistant sign-in. |
| `DATABASE_URL` | ✅ | `postgresql://user:password@host:5432/db?schema=public` |
| `AUTH_SECRET` | ✅ | Long random string, unique per shop, never changed after go-live |
| `REDIS_URL` | recommended | `redis://localhost:6379/N`. Without it the site sends emails itself and the worker runs schedules on timers. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | seed only | First Owner admin. Blank password = random one printed by the seed. |
| `SEED_ON_BUILD` | — | `demo` or `empty`: seed during `npm run build` (hosted databases) |
| `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD` | — | Public demo only: fill in and lock the demo admin login |

### Email (SMTP)
`MAIL_HOST`, `MAIL_PORT` (587), `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`. Without `MAIL_HOST`, emails are printed to the log instead of sent.

### Razorpay
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Razorpay only appears at checkout when the keys are set **and** it is switched on in Settings → Payments.

### Courier (Shiprocket)
| Variable | What it is |
|---|---|
| `SHIPPING_DRIVER` | `shiprocket`, or blank for flat delivery fees only |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` | An **API user** from Shiprocket → Settings → API (not the login) |
| `SHIPROCKET_PICKUP_LOCATION` | Pickup location name in Shiprocket (default `Primary`) |
| `SHIPROCKET_CHANNEL_ID` | Optional channel id |
| `SHIPROCKET_WEBHOOK_TOKEN` | Same token as Shiprocket's webhook `x-api-key` |
| `SHIPPING_DEFAULT_WEIGHT_GRAMS`, `SHIPPING_DEFAULT_LENGTH_CM`, `SHIPPING_DEFAULT_BREADTH_CM`, `SHIPPING_DEFAULT_HEIGHT_CM` | Parcel defaults when a variant has no weight (500 g, 25 × 20 × 5 cm) |

### Instagram and Facebook
`INSTAGRAM_ACCOUNT_ID`, `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_APP_SECRET`, `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `FACEBOOK_APP_SECRET`, `META_WEBHOOK_VERIFY_TOKEN` (any random string, typed into Meta's webhook form too), optional `META_GRAPH_VERSION`. Tokens are copied into the database encrypted and refreshed by the worker.

### WhatsApp Cloud API
`WHATSAPP_WABA_ID`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN` (a permanent System User token), `WHATSAPP_APP_SECRET`. Optional: `WHATSAPP_RATE_MARKETING`, `WHATSAPP_RATE_UTILITY`, `WHATSAPP_RATE_AUTHENTICATION` (₹ per message before GST), `WHATSAPP_TAX_PERCENT` (18), `WHATSAPP_SEND_RATE` (messages per second, 20), `WHATSAPP_DEDUPE_HOURS` (24), `WHATSAPP_GRAPH_VERSION`, `WHATSAPP_CURRENCY`.

### Phone alerts, mobile app and AI assistant
| Variable | What it is |
|---|---|
| `FCM_CREDENTIALS_PATH` | Path to the Firebase service-account JSON file |
| `SHOP_APP_SCHEME` | Deep-link scheme of the shop's mobile app for QR sign-in (default `branziastore`) |
| `AI_ASSISTANT_REDIRECT_ORIGINS` | Extra allowed OAuth redirect origins, comma separated (Claude, ChatGPT and localhost are allowed already) |

### Tests only
| Variable | What it is |
|---|---|
| `E2E_BASE_URL` | Run the browser tests against a server that is already running |
| `E2E_PORT` | Port for the server the tests start themselves (3100) |
| `E2E_BROWSER_CHANNEL` | `chrome` to use the installed Chrome instead of Playwright's Chromium |
| `E2E_KEEP_ORDERS` | `1` keeps the test orders instead of deleting them afterwards |

---

## 12. Troubleshooting

| Problem | Check |
|---|---|
| **502 Bad Gateway** | `pm2 status`: is `acme-web` online? `pm2 logs acme-web --lines 100`. Is the port in nginx the same as `PORT`? |
| Build fails at `prisma migrate deploy` | `DATABASE_URL` is wrong, or the database user doesn't own the database. Test with `psql "$DATABASE_URL"` (without `?schema=public`). |
| Signed out straight after signing in | Open the site over `https://`. Sign-in cookies are secure-only in production, so plain `http://` (or the bare IP and port) can't keep a session. |
| Uploads fail ("413 Request Entity Too Large") | `client_max_body_size` in the nginx site. |
| Uploaded photos give 404 after a move | `storage/uploads` wasn't copied. It isn't in git. |
| Emails don't arrive | Settings → Emails → Send test email, then `pm2 logs acme-worker` (with Redis the worker sends them). Check SMTP details and SPF/DKIM. |
| Unpaid Razorpay orders never cancel, broadcasts don't send | The worker isn't running: `pm2 restart acme-worker`. Run every schedule once by hand with `npm run worker -- --once`. |
| Razorpay paid but order still "Pending" | Webhook URL and `RAZORPAY_WEBHOOK_SECRET` in the Razorpay dashboard. Razorpay → Webhooks shows each delivery and its response. |
| Instagram / WhatsApp "token can't be read" | `AUTH_SECRET` was changed. The worker copies the tokens from `.env` again on its next sync; check the tokens there are still valid. |
| Server out of memory during `npm run build` | Add swap: `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`, and add it to `/etc/fstab`. |
