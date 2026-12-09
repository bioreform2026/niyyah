#!/usr/bin/env bash
# Weekly restore drill: take the newest dump from R2, decrypt it, restore it into a throwaway
# database and check the data is really there. A backup that has never been restored isn't a backup.
# Needs: AGE_IDENTITY, RESTORE_URL (empty Postgres), R2_ACCOUNT_ID, R2_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
set -euo pipefail
: "${AGE_IDENTITY:?}" "${RESTORE_URL:?}" "${R2_BUCKET:?}"
ENDPOINT="${R2_ENDPOINT:-https://${R2_ACCOUNT_ID:?}.r2.cloudflarestorage.com}"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT

KEY="$(aws s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix pgdump/ --endpoint-url "$ENDPOINT" --query 'Contents[].[LastModified,Key]' --output text 2>/dev/null | sort | tail -1 | cut -f2)"
[ -n "$KEY" ] && [ "$KEY" != "None" ] || { echo "No dumps found in R2"; exit 1; }
aws s3 cp "s3://$R2_BUCKET/$KEY" "$WORK/latest.dump.age" --endpoint-url "$ENDPOINT" --only-show-errors

printf '%s\n' "$AGE_IDENTITY" > "$WORK/id.txt"; chmod 600 "$WORK/id.txt"
age --decrypt --identity "$WORK/id.txt" --output "$WORK/latest.dump" "$WORK/latest.dump.age"
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$RESTORE_URL" "$WORK/latest.dump"

REPORT="$(psql "$RESTORE_URL" -At -F ' ' -c "
  select 'users', count(*)::text from users union all select 'tasks', count(*)::text from tasks
  union all select 'objectives', count(*)::text from objectives union all select 'pages', count(*)::text from pages
  union all select 'salah_logs', count(*)::text from salah_logs
  union all select 'newest_task', coalesce(replace(max(created_at)::text, ' ', 'T'), 'none') from tasks")"
echo "$REPORT"
USERS="$(awk '$1=="users"{print $2}' <<<"$REPORT")"
[ "${USERS:-0}" -gt 0 ] || { echo "Restored database has no users"; exit 1; }
echo "Restore drill passed for $KEY"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  { echo "### Restore drill passed"; echo "Backup: \`$KEY\`"; echo '```'; echo "$REPORT"; echo '```'; } >> "$GITHUB_STEP_SUMMARY"
fi
