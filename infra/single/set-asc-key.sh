#!/usr/bin/env bash
# Puts the App Store Connect API key (store coupons: Apple offer-code custom codes) into server.env on the
# PRODUCTION server only, then checks that Apple accepts it. Run LOCALLY with your own SSH key:
#
#   bash infra/single/set-asc-key.sh ~/Downloads/AuthKey_<KEYID>.p8 <KEY_ID> <ISSUER_ID> <APP_ID> root@<production-ip>
#
# Design: docs/superpowers/specs/2026-12-09-store-coupons-design.md §8 and §10. The ASC API has no sandbox
# switch, so the key never goes to the test server (test.park-shield.de uses the fake adapter); the script
# refuses that host. The .p8 is copied to the server, read once into ASC_PRIVATE_KEY (one line, line breaks
# as \n like FCM_PRIVATE_KEY) and shredded there. The key itself is never printed. A copy of the old
# server.env is kept as server.env.bak-asc (delete it once the check passed). No service is restarted: no
# running code reads ASC_* yet. Delete your local .p8 afterwards (the script prints the command).
set -euo pipefail

P8="${1:?usage: set-asc-key.sh <AuthKey.p8> <KEY_ID> <ISSUER_ID> <APP_ID> root@<production-ip>}"
KEY_ID="${2:?key id missing}"
ISSUER_ID="${3:?issuer id missing}"
APP_ID="${4:?app id missing}"
SERVER="${5:?production server missing (root@<ip>)}"
[[ -s $P8 ]] || { echo "not found: $P8" >&2; exit 1; }
grep -q 'BEGIN PRIVATE KEY' "$P8" || { echo "not a .p8 private key: $P8" >&2; exit 1; }
[[ $KEY_ID =~ ^[A-Z0-9]{10}$ ]] || { echo "bad key id: $KEY_ID" >&2; exit 1; }
[[ $ISSUER_ID =~ ^[0-9a-f-]{36}$ ]] || { echo "bad issuer id: $ISSUER_ID" >&2; exit 1; }
[[ $APP_ID =~ ^[0-9]+$ ]] || { echo "bad app id: $APP_ID" >&2; exit 1; }
case "$SERVER" in *test.park-shield.de* | *169.58.40.184*)
  echo "refused: the ASC key belongs on production only (staging uses the fake adapter)" >&2
  exit 1
  ;;
esac

scp -q "$P8" "$SERVER:/root/asc-key.p8"
ssh "$SERVER" "ASC_KEY_ID='$KEY_ID' ASC_ISSUER_ID='$ISSUER_ID' ASC_APP_ID='$APP_ID' bash -s" <<'REMOTE'
set -euo pipefail
cd /opt/parkshield/src/infra/single
trap 'shred -u /root/asc-key.p8 2>/dev/null || rm -f /root/asc-key.p8' EXIT
grep -q '^APP_ENV=production' server.env || { echo "refused: this server.env is not APP_ENV=production" >&2; exit 1; }
cp -p server.env server.env.bak-asc
chmod 600 server.env server.env.bak-asc
python3 - /root/asc-key.p8 server.env <<'PY'
import os, sys
key = open(sys.argv[1]).read().strip().replace('\n', '\\n')
path = sys.argv[2]
values = {
    'ASC_KEY_ID': os.environ['ASC_KEY_ID'],
    'ASC_ISSUER_ID': os.environ['ASC_ISSUER_ID'],
    'ASC_APP_ID': os.environ['ASC_APP_ID'],
    'ASC_PRIVATE_KEY': key,
}
out, seen = [], set()
for line in open(path).read().splitlines():
    name = line.split('=', 1)[0]
    if name in values:
        out.append(f'{name}={values[name]}')
        seen.add(name)
    else:
        out.append(line)
out += [f'{k}={v}' for k, v in values.items() if k not in seen]
with open(path, 'w') as f:
    f.write('\n'.join(out) + '\n')
print(f"ASC_* set (key {values['ASC_KEY_ID']}, app {values['ASC_APP_ID']}, private key {len(key)} chars)")
PY

# Check: an ES256 JWT signed with the key, one read-only GET. Prints the HTTP status and the bundle id only.
docker compose run --rm --no-deps -T api node -e '
const c = require("node:crypto");
const b = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = b({ alg: "ES256", kid: process.env.ASC_KEY_ID, typ: "JWT" });
const body = b({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 600, aud: "appstoreconnect-v1" });
const key = c.createPrivateKey(process.env.ASC_PRIVATE_KEY.replace(/\\n/g, "\n"));
const sig = c.sign("sha256", Buffer.from(head + "." + body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
fetch("https://api.appstoreconnect.apple.com/v1/apps/" + process.env.ASC_APP_ID + "?fields[apps]=bundleId", {
  headers: { authorization: "Bearer " + head + "." + body + "." + sig },
}).then(async (r) => {
  const j = await r.json().catch(() => ({}));
  console.log("ASC check: HTTP " + r.status + (j.data ? " bundleId=" + j.data.attributes.bundleId : " " + JSON.stringify(j.errors?.[0]?.code ?? "")));
  process.exit(r.ok ? 0 : 1);
}, (e) => { console.log("ASC check failed: " + e.message); process.exit(1); });
'
REMOTE
echo "Done. Now delete the local key file: rm -P \"$P8\""
