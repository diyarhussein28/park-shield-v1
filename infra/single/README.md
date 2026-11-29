# Single-server stack (Contabo or Hetzner)

Currently running on a Contabo Cloud VPS (Germany, `test.park-shield.de`). One VM running the website, scanner page, public API, worker, PostgreSQL 18, Valkey and
Caddy (automatic HTTPS) with Docker Compose. It exists to test real providers — first of all the
Twilio WhatsApp/SMS webhooks — on a public HTTPS domain before the full staging topology
(`infra/terraform` + `infra/ansible`: load balancer, five servers, WireGuard, Object Storage) is
built.

**This file's set-up is the test stack.** Production uses the same files on its own server in
production mode (section „Production“ below). The test stack runs with `APP_ENV=ci`: providers without keys use the fake
adapters and the dev inbox `/dev/postfach` is on. Therefore Caddy puts the whole site behind basic
auth; only `/v1/webhooks/*` stays open (Twilio and Stripe verify by signature). There are no
ops app and no ops API yet. Do not put real customer data on it before production mode.

## Files

| File                   | Where it runs | What it does                                                                              |
| ---------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `bootstrap.sh`         | server, once  | Docker, Compose, swap, unattended upgrades, SSH keys only                                 |
| `deploy.sh`            | your computer | ship `origin/main`, build images on the server, migrate, restart                          |
| `setup-env.sh`         | server, once  | writes `.env` (Compose/Caddy) and `server.env` (apps) with new secrets                    |
| `install-backup.sh`    | server, once  | backup encryption key + nightly cron (03:15)                                              |
| `backup.sh`            | server, cron  | encrypted pg_dump to Object Storage, restore check, 30-day retention                      |
| `set-fcm-key.sh`       | your computer | Firebase service account JSON → `FCM_*` in `server.env`, restart api                      |
| `copy-env-keys.sh`     | your computer | copy shared provider keys from one server's `server.env` to another's, values never shown |
| `compose.yml`          | server        | the stack; all containers on the host network, bound to 127.0.0.1                         |
| `Caddyfile`            | server        | TLS 1.2 (AEAD only) + 1.3, basic auth, privacy-filtered access log, webhooks open         |
| `Caddyfile.production` | server        | production: same TLS and log filter, no basic auth, no ops routes (`CADDYFILE`)           |

`.env`, `server.env` and `data/` exist only on the server (git-ignored, never synced).

## Set-up

1. **Hetzner Cloud console:** create a server — Ubuntu 24.04, location `fsn1` or `nbg1`, at least
   8 GB RAM (the image build needs it; ARM types work), your SSH key. Create a firewall with inbound
   TCP 22, 80, 443 and UDP 443 and attach it.
2. **DNS:** an A record for the test domain (e.g. `staging.parkshield.de`) pointing to the server
   IP. Without a domain, `<ip-with-dashes>.sslip.io` (e.g. `203-0-113-5.sslip.io`) also gets a
   certificate.
3. Prepare the server:
   ```bash
   ssh root@<ip> 'bash -s' < infra/single/bootstrap.sh
   ```
4. Copy the code and build the images (the first run stops after the build):
   ```bash
   infra/single/deploy.sh root@<ip>
   ```
5. Generate the secrets on the server (asks for the basic auth password):
   ```bash
   ssh -t root@<ip> 'cd /opt/parkshield/src/infra/single && bash setup-env.sh <domain> <user>'
   ```
6. Add provider keys on the server (`nano /opt/parkshield/src/infra/single/server.env`). Keys never
   go into the repo or a chat.
7. Deploy again; this migrates the database and starts everything:
   ```bash
   infra/single/deploy.sh root@<ip>
   ```
8. Check: `curl -u <user> https://<domain>/v1/ready`.

Later deploys: step 7 only. After editing `server.env` on the server:
`docker compose up -d --force-recreate api worker web`.

### Deploying as a team

`deploy.sh` is safe to run from several laptops:

- It deploys **exactly the commit `origin/main` points to** (`git archive`), never your working
  tree: push first, then deploy. Uncommitted or unpushed changes are reported and left out.
- It **refuses to roll back**: if the server runs a commit that is not part of `origin/main`
  (for example after `main` was force-pushed), it stops. To undo a bad deploy, `git revert` it on
  `main`, push and deploy again (no flag needed). `ALLOW_ROLLBACK=1` overrides the check and is
  only for a deliberately rewritten `main`.
- **One deploy at a time:** a lock (`/opt/parkshield/deploy.lock`) shows who is deploying. A crashed
  deploy can leave it behind; the error message says how to remove it.
- **History:** `ssh root@<ip> tail /opt/parkshield/deploys.log` (time, person, commit, subject);
  the running commit is in `/opt/parkshield/src/DEPLOYED_COMMIT`.

## Production (park-shield.de, own server)

Owner decision 2026-11-29: production runs this same single-server stack on **its own** Contabo VPS
(6 vCPU, 12 GB RAM, 100 GB NVMe, Ubuntu 24.04); the test server stays as staging on
`test.park-shield.de`. Differences to the test stack:

|              | Test server                        | Production                                                    |
| ------------ | ---------------------------------- | ------------------------------------------------------------- |
| `APP_ENV`    | `ci` (fakes allowed, dev inbox)    | `production` (refuses to start with a missing key)            |
| Caddy        | `Caddyfile`: basic auth, `noindex` | `Caddyfile.production`: open, indexed (`CADDYFILE` in `.env`) |
| Captcha      | Friendly Captcha fake              | none (`CAPTCHA_PROVIDER=none`)                                |
| Stripe       | test mode                          | live (`STRIPE_PRICE_YEARLY` preset to the live 19,99 € price) |
| Ops app      | `ops.test.park-shield.de`          | SSH tunnel only (AD-01), `OPS_BASE_URL=http://localhost:3001` |
| Deploys      | `origin/main`                      | a pushed **tag** on main only (`REQUIRE_TAG=1` in `.env`)     |
| Backups      | `parkshield-backups`, daily        | `parkshield-prod-backups`, every 6 hours                      |
| Audit bucket | `parkshield-audit`                 | `parkshield-prod-audit`                                       |

Secrets of production are new ones (`setup-env.sh --production`), never copied from the test server:
production and test must not share `DATA_KEY_V1`, `SESSION_SECRET`, `PHONE_PEPPER` or database
passwords.

### First set-up

1. **Server:** add your SSH public key in the Contabo control panel (or `ssh-copy-id root@<ip>` with the
   order password), check `ssh root@<ip>` works with the key, then:
   ```bash
   ssh root@<ip> 'bash -s' < infra/single/bootstrap.sh
   ```
   (password logins are off afterwards). Every person uses their own key.
2. **Object Storage** (Contabo panel, region `eu2`, same account as the test buckets):
   - `parkshield-prod-audit` with **Object Lock** (versioning on),
   - `parkshield-prod-backups` (no lock),
   - an S3 key pair for production (not the test server's, if the panel allows one per bucket set).
3. **Release tag** of a version that runs on the test server:
   ```bash
   git tag -a v1.0.0 -m "First production release" <commit on main>
   git push origin v1.0.0
   ```
4. **Code and images** (the first run stops after the build):
   ```bash
   infra/single/deploy.sh root@<ip> v1.0.0
   ```
5. **Secrets** on the server:
   ```bash
   ssh -t root@<ip> 'cd /opt/parkshield/src/infra/single && bash setup-env.sh --production park-shield.de'
   ```
   Copy `server.env` once into the password manager (it holds `DATA_KEY_V1` and `PHONE_PEPPER`; losing
   them means losing data).
6. **Live keys** into `server.env` (`ssh -t root@<ip> 'nano /opt/parkshield/src/infra/single/server.env'`),
   every empty key under „Providers“: Stripe live secret key, Mailjet, Twilio (`TWILIO_VERIFY_SERVICE_SID`
   too), RevenueCat, S3 keys, `APP_IOS_TEAM_ID`, `APP_ANDROID_SHA256`, store URLs once the apps are live.
   The keys both servers share (Mailjet, Twilio, S3, Firebase, app IDs) can be copied server to
   server without showing a value: `bash infra/single/copy-env-keys.sh root@<test-ip> root@<prod-ip>`
   (refuses the generated secrets and Stripe/RevenueCat keys). Otherwise FCM from your computer: `bash infra/single/set-fcm-key.sh <service-account.json> root@<ip>`. Decide
   `VEHICLE_STATUS_ENABLED`.
7. **Start** (migrates the empty database and starts everything; the API names every key still missing):
   ```bash
   infra/single/deploy.sh root@<ip> v1.0.0
   ssh root@<ip> 'cd /opt/parkshield/src/infra/single && docker compose ps && docker compose logs --tail 30 api'
   ```
8. **Backups:** `ssh -t root@<ip> "bash /opt/parkshield/src/infra/single/install-backup.sh '15 */6 * * *'"`,
   then one run by hand (`/opt/parkshield/src/infra/single/backup.sh`) and the key off the server
   (`ssh root@<ip> cat /root/parkshield-backup.key` → password manager).
9. **First staff account** (on the server): `bash ops-invite.sh <e-mail> "<name>" superadmin`, then the
   tunnel `ssh -N -L 3001:127.0.0.1:3001 root@<ip>` and the printed link in Chrome.
10. **DNS switch** (Strato): `park-shield.de` (A, no AAAA) and `www` to the new IP. Do **not** touch MX,
    DMARC, SPF or the Mailjet records. Caddy gets the certificates by itself once DNS points here
    (`dig +short park-shield.de`). The test server keeps `test.park-shield.de`; remove `PUBLIC_DOMAIN`
    from its `.env` and recreate its Caddy, or it keeps asking for a certificate it can no longer get.
11. **Webhooks** to the live domain: Stripe live (`/v1/webhooks/stripe`, the 7 events in AGENTS.md §4,
    signing secret → `STRIPE_WEBHOOK_SECRET`), RevenueCat production (`/v1/webhooks/revenuecat`,
    Authorization → `REVENUECAT_WEBHOOK_AUTH`). After editing `server.env`:
    `docker compose up -d --force-recreate api worker web ops-api`.
12. **Check:** `https://park-shield.de/v1/ready`, the home page, `/.well-known/assetlinks.json`, a
    production app build (EAS profile `production`) through sign-up, a real Stripe payment and its
    refund, a scan, the push and one escalation SMS.

### Later releases

Test on the test server first (`deploy.sh root@<test-ip>`), then tag that commit and ship it:

```bash
git tag -a v1.0.1 -m "…" <tested commit> && git push origin v1.0.1
infra/single/deploy.sh root@<prod-ip> v1.0.1
```

A Snapshot in the Contabo panel before a release with migrations makes a rollback quick (2 are
included). `deploy.sh` refuses a tag that is not on `main` or that would remove what is live.

## Twilio

- `TWILIO_WEBHOOK_BASE_URL` is preset to `https://<domain>`; the signature check uses this exact
  origin.
- WhatsApp sender → "incoming message" URL: `https://<domain>/v1/webhooks/twilio/whatsapp`.
- SMS status callbacks go to `https://<domain>/v1/webhooks/twilio/sms`; the code sets them per
  message.

## Ops app (back office)

The ops API (`ops-api`, :4001) and the ops app (`ops`, :3001) run on the server but listen on
127.0.0.1 only and are not behind Caddy (AD-01: never public). Staff open them through an SSH
tunnel; `OPS_BASE_URL=http://localhost:3001`, so passkeys are registered for `localhost`.

```bash
# on the server, once: first superadmin (prints a one-time link, valid 72 h)
bash ops-invite.sh you@example.com "Your Name" superadmin
# on your computer: keep this open while you use the ops app
ssh -N -L 3001:127.0.0.1:3001 root@<server-ip>
```

Then open the printed link (`http://localhost:3001/einladung#t=…`) in Chrome and register a passkey
(Touch ID, Windows Hello or a security key). Later sign-ins: tunnel + http://localhost:3001.

### Test server: ops app on its own subdomain (temporary)

Since 2026-11-18 the test server also serves the ops app at `https://ops.test.park-shield.de`
(Caddyfile block `{$OPS_DOMAIN}`), behind the same basic auth as the test site and then the staff
passkey. Set up:

1. DNS: A record `ops.test` → server IP (Strato).
2. `.env`: `OPS_DOMAIN=ops.test.park-shield.de`; `server.env`:
   `OPS_BASE_URL=https://ops.test.park-shield.de`.
3. `docker compose up -d --force-recreate api worker ops-api ops caddy`.
4. Passkeys bind to the host in `OPS_BASE_URL`, so every staff member needs a new invite
   (`ops-invite.sh`) and registers a new passkey; `localhost` passkeys stop working.

**Undo before go-live** (production keeps the ops app VPN-only, AD-01): remove the `{$OPS_DOMAIN}`
block and `OPS_DOMAIN`, set `OPS_BASE_URL` back (production: the VPN host from Ansible), re-invite
staff, delete the `ops.test` DNS record.

### Public website on `park-shield.de` (replaces the Vercel preview, 2026-11-24)

Until go-live the real domain shows only the public pages (landing page, help centre, legal pages, the
e-mail images under `/email/*` and the app-link files under `/.well-known/*`), served by this stack's
web app through the Caddyfile block `{$PUBLIC_DOMAIN}`. Sign-in, portal, scanner, `/v1` and `/dev`
redirect to the home page there, because this stack still runs in test mode. Pages stay `noindex`.

Switch-over (order matters: the e-mail logos and the Webmail signatures load from
`https://park-shield.de/email/…`, so Vercel stays until the server answers):

1. Server `.env`: `PUBLIC_DOMAIN=park-shield.de`; deploy (the Caddyfile comes from `origin/main`), then
   `docker compose up -d --force-recreate caddy`.
2. Strato DNS: note the current `park-shield.de` A/AAAA records and the `www` record (Vercel), then
   point `park-shield.de` (A, delete any AAAA) and `www` (A or CNAME) at the server IP. **Do not touch**
   MX, DMARC, the SPF TXT and the Mailjet records.
3. When DNS has switched (`dig +short park-shield.de`), Caddy gets the certificates by itself. Check
   `https://park-shield.de/`, `/impressum`, `/datenschutz`, `/email/parkshield-logo.png`,
   `/.well-known/assetlinks.json`, and that `https://www.park-shield.de/` redirects; send yourself one
   test e-mail and look at the logo.
4. Only then remove the domain from the Vercel project and delete the project (vercel.com → project
   `parkshield` → Settings → Delete). The preview URL `parkshield-seven.vercel.app` ends with it.

At go-live (docs/status.md §1 step 5) the block is replaced by the full site: `DOMAIN=park-shield.de`,
`APP_ENV=production`, no basic auth, `PUBLIC_DOMAIN` removed.

## Useful commands (on the server, in `/opt/parkshield/src/infra/single`)

```bash
docker compose ps
docker compose logs -f api worker
docker compose exec postgres psql -U parkshield
docker compose down            # stop (data stays in the volumes)
```

## Object Storage (audit log and backups)

Contabo Object Storage, EU, endpoint `https://eu2.contabostorage.com`, region `eu2`. The keys go into
`server.env` by hand (`S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`,
`AUDIT_BUCKET=parkshield-audit`). Buckets:

- `parkshield-audit`: created with Object Lock (versioning on). The app writes each audit export in
  COMPLIANCE mode; tested: a locked object can neither be deleted nor have its retention shortened.
- `parkshield-backups`: `db/parkshield-<UTC time>.dump.enc`, AES-256 encrypted with
  `/root/parkshield-backup.key`. Keep a copy of that key off the server; without it no backup can be
  read.

Restore by hand (on the server):

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:/root/parkshield-backup.key \
  -in /root/backups/<file>.dump.enc > /root/restore.dump
docker compose exec -T postgres pg_restore -U parkshield -h 127.0.0.1 -d <database> --no-owner < /root/restore.dump
```

Log: `/var/log/parkshield-backup.log`. Run one now: `/opt/parkshield/src/infra/single/backup.sh`.

### Alert photos are not backed up (Phase 2)

Photos sent with alerts (`ALERT_PHOTOS_ENABLED`) live encrypted in the Docker volume `alert-media`
(`/var/lib/parkshield/alert-media` in the api and worker containers). `backup.sh` dumps PostgreSQL only
and must **never** include this volume: photos are deleted after 30 days or at once after an abuse
report, and a backup copy would outlive that. Each file has its own key, stored wrapped in PostgreSQL;
a database backup therefore contains keys but no files, and a deleted key makes any stray copy of a file
unreadable (crypto-shredding). After a restore from backup, photos of the last days are simply gone.
