#!/usr/bin/env bash
set -euo pipefail
APP_DIR="/home/elie/code/caltrack"
DB="$APP_DIR/calories.db"
BACKUP_DIR="/home/elie/backups/caltrack"
ts="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"
if [ ! -f "$DB" ]; then
  echo "CalTrack DB not found: $DB" >&2
  exit 1
fi
sqlite3 "$DB" 'PRAGMA integrity_check;' | grep -qx 'ok'
sqlite3 "$DB" ".backup '$BACKUP_DIR/calories-$ts.db'"
sqlite3 "$DB" .dump > "$BACKUP_DIR/calories-$ts.sql"
gzip -f "$BACKUP_DIR/calories-$ts.sql"
ln -sfn "$BACKUP_DIR/calories-$ts.db" "$BACKUP_DIR/latest.db"
echo "Backed up CalTrack DB:"
echo "- $BACKUP_DIR/calories-$ts.db"
echo "- $BACKUP_DIR/calories-$ts.sql.gz"
