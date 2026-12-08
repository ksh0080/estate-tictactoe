#!/usr/bin/env bash
set -u
export ESTATE_BASE_URL=http://127.0.0.1:3044/estate-tictactoe/ ESTATE_GAME_URL=http://127.0.0.1:3044/estate-tictactoe/game/ PYTHONDONTWRITEBYTECODE=1 ESTATE_TUTORIAL_B=1 TZ=Asia/Seoul
d="/workspace/shared/ui-imp-03-r4/$(git rev-parse --short HEAD)"
mkdir -p "$d"
run_check() {
  local label=$1
  shift
  (git rev-parse HEAD; date -Is; printf '%s ' "$@"; printf '\n'; "$@"; rc=$?; date -Is; echo "exit=$rc"; exit "$rc") >"$d/$label.log" 2>&1
}
run_check syntax bash -c 'node --check assets/game.js && node --check assets/property-presentation.js && git diff HEAD^ HEAD --check && git diff --check'
run_check mvp node tests/mvp.cjs
export ESTATE_SCREENSHOTS="$d/views"
for suite in tutorial gp7_r4 gp8 gp7_selection gp7_confirmation gp7_document_return gp23 fix03 ux11 view04_r1 view07 view08 view09 developer_mode ux1215 ms4_review player_experience game_focus system_documents; do
  run_check "$suite" python "tests/${suite}_browser.py" &
  if [ "$(jobs -rp | wc -l)" -ge 6 ]; then wait -n; fi
done
wait
