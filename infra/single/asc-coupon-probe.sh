#!/usr/bin/env bash
# Store coupons PoC P2: runs asc-coupon-probe.mjs inside the production `api` container (the only server
# with ASC_*, see set-asc-key.sh). Run LOCALLY with your own SSH key:
#
#   bash infra/single/asc-coupon-probe.sh list  root@<production-ip>   # read only
#   bash infra/single/asc-coupon-probe.sh probe root@<production-ip>   # + one custom code, deactivated at once
set -euo pipefail
MODE="${1:?usage: asc-coupon-probe.sh <list|probe> root@<production-ip>}"
SERVER="${2:?production server missing (root@<ip>)}"
[[ $MODE == list || $MODE == probe ]] || { echo "mode must be list or probe" >&2; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"
ssh "$SERVER" "cd /opt/parkshield/src/infra/single && grep -q '^ASC_KEY_ID=' server.env && docker compose run --rm --no-deps -T -e ASC_PROBE_MODE=$MODE api node --input-type=module -" <"$HERE/asc-coupon-probe.mjs"
