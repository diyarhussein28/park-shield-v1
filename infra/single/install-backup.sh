#!/usr/bin/env bash
# One-time: creates the backup encryption key and the cron job. Run ON THE SERVER as root:
#   bash /opt/parkshield/src/infra/single/install-backup.sh                  test: daily at 03:15
#   bash /opt/parkshield/src/infra/single/install-backup.sh '15 */6 * * *'   production: every 6 hours
# Running it again with another schedule replaces the cron job (the key stays).
# Afterwards copy the key to a safe place OFF the server (password manager):
#   ssh root@<server> cat /root/parkshield-backup.key
set -euo pipefail

SCHEDULE="${1:-15 3 * * *}"
[[ $(wc -w <<<"$SCHEDULE") -eq 5 ]] || { echo "schedule must be a 5-field cron expression" >&2; exit 1; }
KEY=/root/parkshield-backup.key
if [[ ! -s $KEY ]]; then
  umask 077
  openssl rand -base64 48 >"$KEY"
  echo "Created $KEY - store a copy outside the server, or the backups cannot be decrypted."
fi
chmod 600 "$KEY"

cat >/etc/cron.d/parkshield-backup <<EOF
# Encrypted PostgreSQL backup to Object Storage, with a restore check (infra/single/backup.sh).
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
$SCHEDULE root /opt/parkshield/src/infra/single/backup.sh >>/var/log/parkshield-backup.log 2>&1
EOF
chmod 644 /etc/cron.d/parkshield-backup

cat >/etc/logrotate.d/parkshield-backup <<'EOF'
/var/log/parkshield-backup.log {
  weekly
  rotate 8
  compress
  missingok
  notifempty
}
EOF
echo "Cron installed: '$SCHEDULE' (server time), log /var/log/parkshield-backup.log"
