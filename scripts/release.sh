#!/bin/bash
# Build BrickWinter and publish it as a GitHub release.
#
#   scripts/release.sh            # build + publish v<desktop/package.json version>
#   scripts/release.sh --draft    # build + leave the release as a draft (for testing)
#
# The Mac files are built here; the Windows files are built and smoke-tested
# on a Windows machine by GitHub Actions (.github/workflows/windows.yml). The
# release stays a draft until both are attached, so install links never point
# at a missing file.
#
# Needs: macOS with Xcode command-line tools, the GitHub CLI (gh auth login),
# desktop/.env.local with VITE_SUPABASE_URL / VITE_SUPABASE_KEY for online
# play (and the same values as SUPABASE_URL / SUPABASE_KEY repository
# variables for the Windows build), and the commit to release pushed to
# GitHub. Bump "version" in desktop/package.json first: running copies update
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
head=$(git rev-parse HEAD)
if ! git branch -r --contains "$head" | grep -q .; then
  echo "Push this commit to GitHub first: the Windows build checks it out there." >&2
  exit 1
fi

npm run build --workspace shared
rm -rf desktop/release.noindex
npm run dist --workspace desktop

# tag the released commit, then a draft release with the Mac files
git tag -f "$tag" "$head" >/dev/null
git push -q origin "refs/tags/$tag"
(
  cd desktop/release.noindex
  gh release create "$tag" --draft --verify-tag \
    --title "BrickWinter $version" \
    --notes "Install or update

**Mac:** open Terminal and paste
\`\`\`
curl -fsSL https://milanrayat.github.io/christmas/install.sh | bash
\`\`\`

**Windows:** open PowerShell and paste
\`\`\`
irm https://milanrayat.github.io/christmas/install.ps1 | iex
\`\`\`

Running copies update themselves from the ❄ menu (Check for Updates…)." \
    BrickWinter-arm64.zip BrickWinter-x64.zip BrickWinter.dmg
)

# Windows: build, smoke-test and attach on GitHub Actions
echo "Building the Windows version on GitHub Actions…"
since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
gh workflow run windows.yml -f tag="$tag"
run=""
for _ in $(seq 1 30); do
  run=$(gh run list --workflow windows.yml --event workflow_dispatch --created ">=$since" --json databaseId -q '.[0].databaseId')
  [ -n "$run" ] && break
  sleep 4
done
[ -n "$run" ] || { echo "The Windows build did not start. The draft release $tag has the Mac files only." >&2; exit 1; }
if ! gh run watch "$run" --exit-status --interval 20 >/dev/null; then
  echo "The Windows build failed (gh run view $run --log-failed). The draft release $tag was not published." >&2
  exit 1
fi

if [ -n "$draft" ]; then
  echo "Draft $tag has the Mac and Windows files (not published)"
else
  gh release edit "$tag" --draft=false --latest >/dev/null
  echo "Published $tag"
fi
