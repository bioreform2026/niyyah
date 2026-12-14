#!/usr/bin/env bash
# Independent nightly backup: full pg_dump straight from Neon, encrypted to a public key, stored off-site (Backblaze B2).
# Needs: DATABASE_URL, AGE_RECIPIENT, OFFSITE_ENDPOINT, OFFSITE_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
set -euo pipefail
: "${DATABASE_URL:?}" "${AGE_RECIPIENT:?}" "${OFFSITE_ENDPOINT:?}"
ENDPOINT="${OFFSITE_ENDPOINT:?}"
BUCKET="${OFFSITE_BUCKET:?}"
# s3.<region>.backblazeb2.com carries its region; others (R2) use "auto"
export AWS_REGION="$(sed -nE 's#^https?://s3[.-]([a-z0-9-]+)\.(backblazeb2|amazonaws)\.com.*#\1#p' <<<"$ENDPOINT")"
export AWS_REGION="${AWS_REGION:-${OFFSITE_REGION:-auto}}"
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

aws s3 cp "$WORK/niyyah.dump.age" "s3://$BUCKET/$KEY" --endpoint-url "$ENDPOINT" --only-show-errors
GOT="$(aws s3api head-object --bucket "$BUCKET" --key "$KEY" --endpoint-url "$ENDPOINT" --query ContentLength --output text)"
[ "$GOT" = "$SIZE" ] || { echo "Uploaded size $GOT does not match $SIZE"; exit 1; }
echo "Stored $KEY ($SIZE bytes), verified."
[ -n "${GITHUB_STEP_SUMMARY:-}" ] && echo "Backup stored: \`$KEY\` ($SIZE bytes), verified off-site." >> "$GITHUB_STEP_SUMMARY" || true
