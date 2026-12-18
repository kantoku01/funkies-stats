#!/usr/bin/env bash
# 新しいチーム用の Supabase に、テーブルなどを一度に作る SQL をまとめる。
#   使い方: ./scripts/build-new-team-sql.sh "チーム名" > supabase/setup/<名前>.sql
#   できた SQL を新しいプロジェクトの SQL Editor で1回だけ実行する(ファンキーズのデータは入らない)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TEAM="${1:?チーム名を指定してください}"
echo "-- 新しいチームのセットアップ($TEAM)。supabase/migrations をまとめたもの。空のプロジェクトで1回だけ実行する"
echo "begin;"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo
  echo "-- ===== $(basename "$f") ====="
  cat "$f"
done
echo
echo "-- ===== チームの設定 ====="
printf "update public.team_settings set team_name = '%s', video_url = null, updated_at = now();\n" "${TEAM//\'/\'\'}"
echo "commit;"
