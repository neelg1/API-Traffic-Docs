#!/usr/bin/env bash
# Runs the pinned Mealie image locally for eval recordings.
# Usage: run.sh up | down | spec   (see README.md)
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
BASE_URL="http://localhost:9000"
SPEC_FILE="$HERE/../../ground-truth/mealie.openapi.json"

compose() {
  docker compose --file "$HERE/compose.yml" "$@"
}

case "${1:-}" in
  up)
    # --wait blocks until the image's own healthcheck passes.
    compose up --detach --wait
    echo "Running at $BASE_URL (log in as changeme@example.com / MyPassword)"
    ;;
  down)
    # Also removes the data volume, so every `up` starts from the same state.
    compose down --volumes
    ;;
  spec)
    # Saves the running app's real spec as the eval's ground truth, pretty-printed
    # so diffs stay readable. Fails if the app isn't running.
    curl --fail --silent --show-error "$BASE_URL/openapi.json" |
      node -e 'let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () =>
        process.stdout.write(JSON.stringify(JSON.parse(s), null, 2) + "\n"))' \
      > "$SPEC_FILE"
    echo "Saved $(cd "$(dirname "$SPEC_FILE")" && pwd)/$(basename "$SPEC_FILE")"
    ;;
  *)
    echo "usage: $0 up | down | spec" >&2
    exit 2
    ;;
esac
