#!/bin/bash
# Build BrickWinter and publish it as a GitHub release.
#
#   scripts/release.sh            # build + publish v<desktop/package.json version>
#   scripts/release.sh --draft    # build + create a draft release (for testing)
#
# Needs: macOS with Xcode command-line tools, the GitHub CLI (gh auth login),
# and desktop/.env.local with VITE_SUPABASE_URL / VITE_SUPABASE_KEY for online
# play. Bump "version" in desktop/package.json first: running copies update
# themselves only to a higher version.
set -euo pipefail
cd "$(dirname "$0")/.."

version=$(node -p "require('./desktop/package.json').version")
tag="v$version"
draft=""
[ "${1:-}" = "--draft" ] && draft="--draft"

if ! grep -qs '^VITE_SUPABASE_URL=.\+' desktop/.env.local; then
  echo "warning: desktop/.env.local has no VITE_SUPABASE_URL: this build will have no online play." >&2
  read -r -p "Continue anyway? [y/N] " ok
  [ "$ok" = "y" ] || exit 1
fi
if gh release view "$tag" >/dev/null 2>&1; then
  echo "Release $tag already exists. Bump the version in desktop/package.json." >&2
  exit 1
fi

npm run build --workspace shared
rm -rf desktop/release.noindex
npm run dist --workspace desktop

cd desktop/release.noindex
gh release create "$tag" $draft \
  --title "BrickWinter $version" \
  --notes "Install or update: open Terminal and paste

\`\`\`
curl -fsSL https://milanrayat.github.io/christmas/install.sh | bash
\`\`\`

Running copies update themselves from the ❄ menu (Check for Updates…)." \
  BrickWinter-arm64.zip BrickWinter-x64.zip BrickWinter.dmg
echo "Published $tag"
