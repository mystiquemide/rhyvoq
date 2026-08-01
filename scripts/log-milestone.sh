#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 \"milestone title\" \"details\"" >&2
  exit 2
fi

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
memory_file="$project_root/memory.md"
timestamp="$(date -u '+%Y-%m-%d %H:%M UTC')"
title="$1"
details="$2"

{
  printf '\n### %s | %s\n\n' "$timestamp" "$title"
  printf '%s\n' "$details"
} >> "$memory_file"

echo "Logged milestone: $title"
