#!/usr/bin/env bash
# Copies chosen keys from one server's server.env to another's, server to server, without printing
# any value (only key names). Run LOCALLY with your own SSH key, e.g. test → production:
#
#   bash infra/single/copy-env-keys.sh root@<test-ip> root@<prod-ip> MAILJET_API_KEY MAILJET_SECRET_KEY …
#
# With no key names it copies the provider keys both servers share (same Mailjet, Twilio, S3 and
# Firebase accounts, same app IDs). Never use it for the generated secrets (DATA_KEY_V1, SESSION_SECRET,
# PHONE_PEPPER, passwords) or for Stripe / RevenueCat keys: test and production must differ there.
# The target keeps a backup as server.env.bak-copy (delete it once the stack runs).
set -euo pipefail

from="${1:?usage: copy-env-keys.sh <from> <to> [KEY…]}"
to="${2:?usage: copy-env-keys.sh <from> <to> [KEY…]}"
shift 2
keys=("$@")
if [[ ${#keys[@]} -eq 0 ]]; then
  keys=(MAILJET_API_KEY MAILJET_SECRET_KEY TWILIO_ACCOUNT_SID TWILIO_AUTH_TOKEN TWILIO_SMS_FROM
    TWILIO_VERIFY_SERVICE_SID S3_ACCESS_KEY S3_SECRET_KEY S3_ENDPOINT S3_REGION FCM_PROJECT_ID
    FCM_CLIENT_EMAIL FCM_PRIVATE_KEY APP_IOS_TEAM_ID APP_IOS_BUNDLE_ID APP_ANDROID_PACKAGE APP_ANDROID_SHA256)
fi
for k in "${keys[@]}"; do
  case $k in
    DATA_KEY_* | BIDX_KEY | BLOCK_KEY_* | SESSION_SECRET | PHONE_PEPPER | VAPID_* | DATABASE_URL | VALKEY_URL | STRIPE_* | REVENUECAT_*)
      echo "Refusing to copy $k: it must be different on each server." >&2
      exit 1
      ;;
  esac
  [[ $k =~ ^[A-Z0-9_]+$ ]] || { echo "Invalid key name: $k" >&2; exit 1; }
done
pattern="^($(IFS='|'; echo "${keys[*]}"))="
file=/opt/parkshield/src/infra/single/server.env

# The merge runs on the target: it replaces existing KEY= lines only and prints key names.
merge=$(cat <<'PY'
import os, re, shutil, sys
path = "/opt/parkshield/src/infra/single/server.env"
incoming = {}
for line in sys.stdin.read().splitlines():
    m = re.match(r"^([A-Z0-9_]+)=(.*)$", line)
    if m and m.group(2):
        incoming[m.group(1)] = line
shutil.copy2(path, path + ".bak-copy")
os.chmod(path + ".bak-copy", 0o600)
lines = open(path).read().splitlines()
done = set()
for i, line in enumerate(lines):
    m = re.match(r"^([A-Z0-9_]+)=", line)
    if m and m.group(1) in incoming:
        lines[i] = incoming[m.group(1)]
        done.add(m.group(1))
open(path, "w").write("\n".join(lines) + "\n")
os.chmod(path, 0o600)
print("set:", " ".join(sorted(done)) or "(nothing)")
missing = sorted(set(incoming) - done)
if missing:
    print("not in target server.env, skipped:", " ".join(missing))
PY
)

ssh "$from" "grep -E '$pattern' $file" | ssh "$to" "python3 -I -c $(printf '%q' "$merge")"
echo "Restart the apps on $to after the last key: docker compose up -d --force-recreate api worker web ops-api"
