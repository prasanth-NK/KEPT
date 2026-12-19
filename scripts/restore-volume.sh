#!/usr/bin/env bash
# Put a backup from scripts/backup-volume.sh back on Fly.
# Usage: bash scripts/restore-volume.sh backups/again-loyalty-20261213-031000.tgz
#
# APP=again-loyalty       the Fly app
# BACKUP_DIR=backups      where the safety copy goes
# PUBLIC_URL              where to wait for /api/health
set -euo pipefail

APP="${APP:-again-loyalty}"
DATA_DIR="${DATA_DIR:-/data}"
DEST="${BACKUP_DIR:-backups}"
PUBLIC_URL="${PUBLIC_URL:-https://$APP.fly.dev}"
HERE="$(cd "$(dirname "$0")" && pwd)"
file="${1:-}"

say() { printf '%s\n' "$*"; }
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }

[ -n "$file" ] || die "Usage: scripts/restore-volume.sh backups/again-loyalty-YYYYMMDD-HHMMSS.tgz"
[ -f "$file" ] || die "No such file: $file"
# No pipe here: grep -q stops early and would kill tar with SIGPIPE.
grep -qx 'pg/PG_VERSION' < <(tar -tzf "$file" 2>/dev/null) || die "This file is not a backup of the database."

command -v flyctl >/dev/null 2>&1 || die "flyctl is not installed. See https://fly.io/docs/flyctl/install/"

say "1/5 Safety copy of the current data ..."
if ! APP="$APP" BACKUP_DIR="$DEST" "$HERE/backup-volume.sh"; then
  die "The safety copy failed, so nothing was changed."
fi

stamp="$(date -u +%Y%m%d-%H%M%S)"
remote="/tmp/restore-$stamp.tgz"

say "2/5 Uploading the backup ..."
flyctl sftp put -a "$APP" "$file" "$remote" || die "The upload failed."

say "3/5 Unpacking next to the live data ..."
flyctl ssh console -a "$APP" -C "sh -c 'rm -rf $DATA_DIR/restore.new && mkdir -p $DATA_DIR/restore.new && tar -xzf $remote -C $DATA_DIR/restore.new && rm -f $remote && ls -l $DATA_DIR/restore.new'" \
  || die "The unpack failed. The live data is unchanged."

say "4/5 Swapping the folders ..."
flyctl ssh console -a "$APP" -C "sh -c 'rm -rf $DATA_DIR/pg.old && mv $DATA_DIR/pg $DATA_DIR/pg.old && mv $DATA_DIR/restore.new/pg $DATA_DIR/pg && if [ -d $DATA_DIR/restore.new/certs ]; then rm -rf $DATA_DIR/certs.old && mv $DATA_DIR/certs $DATA_DIR/certs.old && mv $DATA_DIR/restore.new/certs $DATA_DIR/certs; fi && rm -rf $DATA_DIR/restore.new'" \
  || die "The swap failed. Run: flyctl ssh console -a $APP -C 'ls -l $DATA_DIR' and put pg.old back with: mv $DATA_DIR/pg.old $DATA_DIR/pg"

say "5/5 Restarting the app ..."
flyctl apps restart "$APP" || die "The restart failed. Try: flyctl machine restart -a $APP"

printf 'Waiting for %s/api/health ' "$PUBLIC_URL"
code=""
for _ in $(seq 1 40); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "$PUBLIC_URL/api/health" 2>/dev/null || true)"
  [ "$code" = "200" ] && break
  printf '.'
  sleep 3
done
printf '\n'

if [ "$code" != "200" ]; then
  say "Health check gave $code. Look at the log: flyctl logs -a $APP"
  say "The old data is still in $DATA_DIR/pg.old."
  exit 1
fi

say "Done. The app answers 200 on the health check: $PUBLIC_URL"
say "Look at your cards, then delete the old folders:"
say "  flyctl ssh console -a $APP -C 'rm -rf $DATA_DIR/pg.old $DATA_DIR/certs.old'"
