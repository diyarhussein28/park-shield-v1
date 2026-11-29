#!/usr/bin/env bash
# Creates .env (compose + Caddy) and server.env (apps) with freshly generated secrets.
# Run ON THE SERVER in /opt/parkshield/src/infra/single after the first image build:
#   bash setup-env.sh <domain> <basic-auth-user>     test stack (APP_ENV=ci, basic auth, fakes allowed)
#   bash setup-env.sh --production <domain>          production (APP_ENV=production, README "Production")
# Never overwrites existing files. Provider keys (Twilio, …) are added to server.env by hand.
set -euo pipefail
cd "$(dirname "$0")"

usage='usage: setup-env.sh <domain> <basic-auth-user> | setup-env.sh --production <domain>'
production=0
if [[ ${1:-} == --production ]]; then
  production=1
  domain="${2:?$usage}"
else
  domain="${1:?$usage}"
  auth_user="${2:?$usage}"
fi

if [[ -e .env || -e server.env ]]; then
  echo ".env or server.env already exists; refusing to overwrite." >&2
  exit 1
fi
if ! docker image inspect parkshield-api:local >/dev/null 2>&1; then
  echo "Image parkshield-api:local missing: run 'docker compose build' first." >&2
  exit 1
fi

hex() { openssl rand -hex 24; }
key32() { openssl rand -base64 32; }

if [[ $production == 0 ]]; then
  read -r -s -p "Basic auth password for ${auth_user}: " auth_pass
  echo
  [[ ${#auth_pass} -ge 12 ]] || { echo "Use at least 12 characters." >&2; exit 1; }
  auth_hash="$(docker run --rm caddy:2 caddy hash-password --plaintext "$auth_pass")"
fi

pg_pass="$(hex)"
valkey_pass="$(hex)"
vapid="$(docker run --rm parkshield-api:local node -e \
  "const k=require('web-push').generateVAPIDKeys();console.log(k.publicKey+' '+k.privateKey)")"
vapid_public="${vapid% *}"
vapid_private="${vapid#* }"

umask 077

if [[ $production == 1 ]]; then
  # CADDYFILE: the production Caddyfile (no basic auth). REQUIRE_TAG: deploy.sh ships only tags here.
  cat > .env <<EOF
DOMAIN=${domain}
CADDYFILE=Caddyfile.production
REQUIRE_TAG=1
POSTGRES_PASSWORD=${pg_pass}
VALKEY_PASSWORD=${valkey_pass}
EOF

  cat > server.env <<EOF
# --- Runtime (production) ------------------------------------------------------
# APP_ENV=production: no fake provider, no dev inbox, no test routes. The API refuses to start while
# a required key below is empty and names it ("Missing provider keys in production: …").
NODE_ENV=production
APP_ENV=production
DATABASE_URL=postgres://parkshield:${pg_pass}@127.0.0.1:5432/parkshield?sslmode=disable
VALKEY_URL=redis://:${valkey_pass}@127.0.0.1:6379/0
SCANNER_BASE_URL=https://${domain}
WEB_BASE_URL=https://${domain}
# The ops app is reached only through an SSH tunnel (README "Ops app"); staff passkeys bind to it.
OPS_BASE_URL=http://localhost:3001
API_HOST=127.0.0.1
API_PORT=4000
API_INTERNAL_URL=http://127.0.0.1:4000
OPS_API_HOST=127.0.0.1
OPS_API_PORT=4001

# --- Generated secrets: NEVER change them, keep an offline copy -------------------
# A lost or changed DATA_KEY_V1 makes stored data unreadable; a new PHONE_PEPPER loses every phone ban.
DATA_KEY_V1=$(key32)
BIDX_KEY=$(key32)
BLOCK_KEY_CURRENT=$(key32)
BLOCK_KEY_PREVIOUS=$(key32)
SESSION_SECRET=$(key32)
PHONE_PEPPER=$(key32)
VAPID_PUBLIC_KEY=${vapid_public}
VAPID_PRIVATE_KEY=${vapid_private}
VAPID_SUBJECT=mailto:contact@park-shield.de

# --- Features (owner decisions) ----------------------------------------------------
# No captcha (2026-11-29): rate limits, phone check and Protected Mode protect the public routes.
CAPTCHA_PROVIDER=none
# Alert photos stay off until LEGAL_REVIEW.md §5 and docs/status.md §4a are done.
ALERT_PHOTOS_ENABLED=false
# „Bin gleich zurück“ (docs/vehicle-status.md): true or false, the owner decides.
VEHICLE_STATUS_ENABLED=false
# Better Stack heartbeat of the worker (optional).
HEARTBEAT_URL_WORKER=

# --- Without an external account ----------------------------------------------------
# Decal orders: print files + job tickets in PRINT_OUTBOX_DIR, staff mark them shipped in ops.
PRINT_PARTNER=manual
PRINT_OUTBOX_DIR=/data/print-outbox
# Contact form: one e-mail per request (reply-to = customer).
SUPPORT_PROVIDER=email
SUPPORT_EMAIL=contact@park-shield.de
# Payment notifications with the customer's letter (LEGAL_REVIEW.md §11).
PAYMENT_NOTIFY_EMAIL=payment@park-shield.de

# --- Providers: LIVE keys only (never test keys, never in git or a chat) -------------
# Stripe live (Developers → API keys); webhook → https://${domain}/v1/webhooks/stripe.
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
# Live yearly price „ParkShield“ 19,99 € incl. VAT (docs/status.md §3). Lifetime needs no price ID.
STRIPE_PRICE_YEARLY=price_1UgxnSC3nTyUBPvPEioUgp8D
# RevenueCat (App Store / Google Play); webhook → https://${domain}/v1/webhooks/revenuecat.
REVENUECAT_SECRET_KEY=
REVENUECAT_WEBHOOK_AUTH=
REVENUECAT_ENTITLEMENT_ID=parkshield_pro
# E-mail: Mailjet (tracking off per message).
MAIL_PROVIDER=mailjet
MAILJET_API_KEY=
MAILJET_SECRET_KEY=
MAIL_FROM=ParkShield <contact@park-shield.de>
# SMS and phone check (Twilio); status callbacks → https://${domain}/v1/webhooks/twilio/sms.
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_SMS_FROM=ParkShield
TWILIO_VERIFY_SERVICE_SID=
TWILIO_WEBHOOK_BASE_URL=https://${domain}
# App push (Firebase service account): fill it with set-fcm-key.sh from your computer.
FCM_PROJECT_ID=
FCM_CLIENT_EMAIL=
FCM_PRIVATE_KEY=
# Object Storage (Contabo eu2): the production buckets, not the test server's.
S3_ENDPOINT=https://eu2.contabostorage.com
S3_REGION=eu2
S3_ACCESS_KEY=
S3_SECRET_KEY=
# Audit log bucket, created with Object Lock (versioning on).
AUDIT_BUCKET=parkshield-prod-audit
# Encrypted database backups (backup.sh).
BACKUP_BUCKET=parkshield-prod-backups

# --- App links and store pages (website) -------------------------------------------
APP_IOS_TEAM_ID=
APP_IOS_BUNDLE_ID=de.parkshield.app
APP_ANDROID_PACKAGE=de.parkshield.app
# SHA-256 of the Google Play app signing key (Play Console → App integrity), colon-separated.
APP_ANDROID_SHA256=
# Empty = „Die App erscheint in Kürze“ on /app.
APP_STORE_URL=
PLAY_STORE_URL=
EOF
else
  # Single quotes keep the bcrypt hash's "$" literal for Compose.
  cat > .env <<EOF
DOMAIN=${domain}
BASIC_AUTH_USER=${auth_user}
BASIC_AUTH_HASH='${auth_hash}'
POSTGRES_PASSWORD=${pg_pass}
VALKEY_PASSWORD=${valkey_pass}
EOF

  cat > server.env <<EOF
# --- Runtime -----------------------------------------------------------------
# APP_ENV=ci: production build that accepts fake providers for missing keys (test stack only;
# Caddy protects the whole site with basic auth because the dev inbox is enabled).
NODE_ENV=production
APP_ENV=ci
SITE_NOINDEX=1
DATABASE_URL=postgres://parkshield:${pg_pass}@127.0.0.1:5432/parkshield?sslmode=disable
VALKEY_URL=redis://:${valkey_pass}@127.0.0.1:6379/0
SCANNER_BASE_URL=https://${domain}
WEB_BASE_URL=https://${domain}
# The ops app is reached only through an SSH tunnel (README "Ops app"); staff passkeys bind to it.
OPS_BASE_URL=http://localhost:3001
API_HOST=127.0.0.1
API_PORT=4000
API_INTERNAL_URL=http://127.0.0.1:4000
OPS_API_HOST=127.0.0.1
OPS_API_PORT=4001

# --- Generated secrets (keep; changing DATA_KEY_V1 makes stored data unreadable) --
DATA_KEY_V1=$(key32)
BIDX_KEY=$(key32)
BLOCK_KEY_CURRENT=$(key32)
BLOCK_KEY_PREVIOUS=$(key32)
SESSION_SECRET=$(key32)
PHONE_PEPPER=$(key32)
VAPID_PUBLIC_KEY=${vapid_public}
VAPID_PRIVATE_KEY=${vapid_private}
VAPID_SUBJECT=mailto:hallo@park-shield.de

# --- Local stand-ins while a provider has no key --------------------------------
PRINT_OUTBOX_DIR=/data/print-outbox
AUDIT_BUCKET_DIR=/data/audit-bucket

# --- Providers without an external account yet -------------------------------------
# Decal orders: print files + job tickets in PRINT_OUTBOX_DIR, staff mark them shipped in ops.
PRINT_PARTNER=manual
# Contact form: one e-mail per request to this mailbox (reply-to = customer). Zammad: SUPPORT_PROVIDER=zammad.
SUPPORT_PROVIDER=email
SUPPORT_EMAIL=contact@park-shield.de

# --- Providers (empty = fake adapter) ---------------------------------------------
# Native app push (Firebase Cloud Messaging service account); empty = fake (dev inbox).
FCM_PROJECT_ID=
FCM_CLIENT_EMAIL=
FCM_PRIVATE_KEY=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_SMS_FROM=
TWILIO_WEBHOOK_BASE_URL=https://${domain}
MAIL_PROVIDER=mailjet
MAILJET_API_KEY=
MAILJET_SECRET_KEY=
MAIL_FROM=ParkShield <hallo@park-shield.de>
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PRICE_YEARLY=
STRIPE_PRICE_MONTHLY=
# Captcha: friendly (keys below; empty = fake on this test stack) or none (production, 2026-11-29).
CAPTCHA_PROVIDER=friendly
FRIENDLY_CAPTCHA_SITEKEY=
FRIENDLY_CAPTCHA_API_KEY=
FRIENDLY_CAPTCHA_ENDPOINT=eu
EOF
fi

mkdir -p data/print-outbox data/audit-bucket
chown -R 1000:1000 data # the app containers run as user "node" (uid 1000)

echo "Wrote .env and server.env (mode 600). Add provider keys to server.env, then:"
if [[ $production == 1 ]]; then
  echo "  (production: fill every empty key under Providers; README \"Production\")"
fi
echo "  docker compose run --rm migrate && docker compose up -d"
