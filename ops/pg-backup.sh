#!/usr/bin/env bash
# Independent nightly backup: full pg_dump straight from Neon, encrypted to a public key, stored in R2.
# Needs: DATABASE_URL, AGE_RECIPIENT, R2_ACCOUNT_ID, R2_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
set -euo pipefail
: "${DATABASE_URL:?}" "${AGE_RECIPIENT:?}" "${R2_BUCKET:?}"
ENDPOINT="${R2_ENDPOINT:-https://${R2_ACCOUNT_ID:?}.r2.cloudflarestorage.com}"
STAMP="$(date -u +%Y-%m-%d-%H%M)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

pg_dump --format=custom --compress=9 --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$WORK/niyyah.dump"

# refuse to upload a dump that doesn't contain the core tables
LIST="$(pg_restore --list "$WORK/niyyah.dump")"
for t in users tasks objectives pages salah_logs; do
  grep -q "TABLE DATA public $t " <<<"$LIST" || { echo "Dump is missing table $t"; exit 1; }
done

age --recipient "$AGE_RECIPIENT" --output "$WORK/niyyah.dump.age" "$WORK/niyyah.dump"
SIZE="$(stat -c %s "$WORK/niyyah.dump.age")"
KEY="pgdump/${STAMP}.dump.age"

aws s3 cp "$WORK/niyyah.dump.age" "s3://$R2_BUCKET/$KEY" --endpoint-url "$ENDPOINT" --only-show-errors
GOT="$(aws s3api head-object --bucket "$R2_BUCKET" --key "$KEY" --endpoint-url "$ENDPOINT" --query ContentLength --output text)"
[ "$GOT" = "$SIZE" ] || { echo "Uploaded size $GOT does not match $SIZE"; exit 1; }
echo "Stored $KEY ($SIZE bytes), verified."
[ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "Backup stored: \`$KEY\` ($SIZE bytes), verified in R2." >> "$GITHUB_STEP_SUMMARY" || true
