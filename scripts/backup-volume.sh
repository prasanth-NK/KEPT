#!/usr/bin/env bash
# Copy the database and the pass certificates off Fly into ./backups.
# Run it on this computer: bash scripts/backup-volume.sh
#
# APP=again-loyalty       the Fly app
# BACKUP_DIR=backups      where the files go
# KEEP_DAYS=30            delete copies older than this
set -euo pipefail

APP="${APP:-again-loyalty}"
DATA_DIR="${DATA_DIR:-/data}"
DEST="${BACKUP_DIR:-backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"

say() { printf '%s\n' "$*"; }
die() { printf 'Error: %s\n' "$*" >&2; exit 1; }

command -v flyctl >/dev/null 2>&1 || die "flyctl is not installed. See https://fly.io/docs/flyctl/install/"
command -v tar >/dev/null 2>&1 || die "tar is not installed."

mkdir -p "$DEST"
stamp="$(date -u +%Y%m%d-%H%M%S)"
name="$APP-$stamp.tgz"
remote="/tmp/$name"
file="$DEST/$name"

say "1/4 Packing $APP:$DATA_DIR/pg and $DATA_DIR/certs ..."
flyctl ssh console -a "$APP" -C "tar -czf $remote -C $DATA_DIR pg certs" \
  || die "The pack failed. Is the app running? Try: flyctl status -a $APP"

say "2/4 Downloading $name ..."
if ! flyctl sftp get -a "$APP" "$remote" "$file"; then
  flyctl ssh console -a "$APP" -C "rm -f $remote" || true
  die "The download failed."
fi
flyctl ssh console -a "$APP" -C "rm -f $remote" || true

say "3/4 Checking the copy ..."
# No pipe here: grep -q stops early and would kill tar with SIGPIPE.
if ! grep -qx 'pg/PG_VERSION' < <(tar -tzf "$file"); then
  die "The copy has no pg/PG_VERSION. Keep your older copies."
fi
if ! grep -q '^certs/' < <(tar -tzf "$file"); then
  say "Note: the copy has no certs folder."
fi
bytes="$(wc -c < "$file" | tr -d ' ')"
[ "$bytes" -gt 10000 ] || die "The copy is only $bytes bytes. Something is wrong."

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$file" > "$file.sha256"
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "$file" > "$file.sha256"
fi

say "4/4 Removing copies older than $KEEP_DAYS days ..."
find "$DEST" -maxdepth 1 -name "$APP-[0-9]*.tgz" -mtime +"$KEEP_DAYS" -print -delete || true
find "$DEST" -maxdepth 1 -name "$APP-[0-9]*.tgz.sha256" -mtime +"$KEEP_DAYS" -print -delete || true

say "Done: $file ($bytes bytes)"
say "Keep a copy off this computer too: a backup on one disk is not a backup."
