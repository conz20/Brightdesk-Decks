#!/usr/bin/env bash
set -euo pipefail

target="${1:-}"
case "$target" in
  linux) builder_image="brightdesk-electron-builder:24.22.3-linux" ;;
  win) builder_image="brightdesk-electron-builder:24.22.3-windows" ;;
  *)
    echo "Usage: bash scripts/build-in-docker.sh <linux|win>" >&2
    exit 2
    ;;
esac

: "${GITHUB_RUN_ID:?GitHub Actions run ID is required}"
: "${GITHUB_WORKSPACE:?GitHub Actions workspace is required}"
: "${RUNNER_TEMP:?GitHub Actions temporary folder is required}"

module_dir="$RUNNER_TEMP/brightdesk-node-modules-${GITHUB_RUN_ID}-$target"
container_home="$HOME/.cache/brightdesk-container-home"

mkdir -p "$module_dir" \
  "$container_home/.cache/electron" \
  "$container_home/.cache/electron-builder"

cleanup() {
  rm -rf "$module_dir"
}
trap cleanup EXIT

if [ "$target" = "win" ]; then
  if [ -z "${GITHUB_SHA:-}" ] || [ -z "${GH_TOKEN:-}" ]; then
    echo "A commit SHA and read-only GH_TOKEN with actions:read are required to retrieve the tested Windows font helper." >&2
    exit 1
  fi
  command -v gh >/dev/null 2>&1 || {
    echo "GitHub CLI (gh) is required to download the tested Windows DirectWrite helper." >&2
    exit 1
  }

  artifact_name="brightdesk-decks-system-font-helper-windows-$GITHUB_SHA"
  helper_dir="$RUNNER_TEMP/brightdesk-font-helper-$GITHUB_RUN_ID"
  mkdir -p "$helper_dir"
  run_id="$(gh run list --workflow .github/workflows/native-system-font-discovery.yml --branch main --commit "$GITHUB_SHA" --status success --limit 10 --json databaseId,headSha --jq ".[] | select(.headSha == \\\"$GITHUB_SHA\\\") | .databaseId" | head -n 1)"
  if [ -z "$run_id" ]; then
    echo "No successful three-platform native font build exists for commit $GITHUB_SHA. Run the native system-font discovery workflow successfully before the Windows cross-build." >&2
    exit 1
  fi

  gh run download "$run_id" --name "$artifact_name" --dir "$helper_dir"
  helper_source="$helper_dir/brightdesk-directwrite-discovery.exe"
  if [ ! -s "$helper_source" ]; then
    echo "The successful native workflow did not contain the expected Windows DirectWrite helper: $artifact_name" >&2
    exit 1
  fi
  mkdir -p "$GITHUB_WORKSPACE/native/system-font-discovery"
  install -m 0755 "$helper_source" "$GITHUB_WORKSPACE/native/system-font-discovery/brightdesk-directwrite-discovery.exe"
fi

docker run --rm --platform linux/amd64 \
  --user "$(id -u):$(id -g)" \
  --env HOME=/home/brightdesk \
  --env WINEPREFIX=/home/brightdesk/.wine \
  --env WINEDEBUG=-all \
  --env DISPLAY= \
  --env WINEDLLOVERRIDES=mscoree,mshtml= \
  --env ELECTRON_CACHE=/home/brightdesk/.cache/electron \
  --env ELECTRON_BUILDER_CACHE=/home/brightdesk/.cache/electron-builder \
  --env npm_config_cache=/home/brightdesk/.npm \
  --env BRIGHTDESK_BUILD_TARGET="$target" \
  --env CSC_LINK --env CSC_KEY_PASSWORD \
  --volume "$GITHUB_WORKSPACE:/project" \
  --volume "$module_dir:/project/node_modules" \
  --volume "$container_home:/home/brightdesk" \
  --workdir /project \
  --entrypoint /bin/bash \
  "$builder_image" \
  -lc '
    set -euo pipefail
    mkdir -p "$HOME"
    node --version
    wine --version
    npm run check:node
    npm ci --no-audit --no-fund

    if [ "$BRIGHTDESK_BUILD_TARGET" = "win" ]; then
      node scripts/patch-electron-builder-nsis.js
      npm run dist:win
      npm run release:prepare -- win
      npm run release:verify:win
      npm run dist:products:win
      npm run release:verify:products:win
    else
      npm run dist:linux
      npm run release:prepare -- linux
      npm run release:verify:linux
      npm run dist:products:linux
      npm run release:verify:products:linux
    fi
  '
