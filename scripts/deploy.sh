#!/usr/bin/env bash
# ============================================
# SCRIPT: Deploy the Common Era site to production
# RUN (from your machine):
#   bash scripts/deploy.sh           build main, upload dist/, check the live site
#   bash scripts/deploy.sh --check   only compare the live site with dist/
# PURPOSE: What we used to do by hand: npm run build, upload dist/ by FTP, and
#   compare the live files with the build.
# NOT INCLUDED: nginx. When commoneragame-nginx.config changes, update it on
#   the server yourself, then: sudo nginx -t && sudo systemctl reload nginx
# SETTINGS (environment variables, all optional):
#   DEPLOY_HOST  ssh target          (default: deploy@commoneragame)
#                Empty (DEPLOY_HOST=) = copy to a folder on this machine, for tests.
#   DEPLOY_DIR   the site's folder   (default: /var/www/commoneragame/dist)
#   DEPLOY_URL   the site's address  (default: https://commoneragame.com)
# STOPS WITHOUT CHANGING THE SITE IF:
#   - this checkout isn't on main, has uncommitted changes, or isn't the same
#     as main on GitHub
#   - the server can't be reached or its folder can't be written to
#   - the build fails, or was made for an API that isn't on https
# ============================================

# -e: stop at the first failing command. -u: an unset variable is an error.
# -o pipefail: a pipeline fails if any command in it fails, not just the last.
set -euo pipefail

# ${VAR-default}, without a colon: an empty DEPLOY_HOST stays empty.
DEPLOY_HOST="${DEPLOY_HOST-deploy@commoneragame}"
DEPLOY_DIR="${DEPLOY_DIR:-/var/www/commoneragame/dist}"
DEPLOY_URL="${DEPLOY_URL:-https://commoneragame.com}"
# "export" lets the small shells that compare files (see compare_live) read it.
export DEPLOY_URL

# Work from the repo's folder, wherever the script was started.
cd "$(dirname "$0")/.."

# The version in a page's footer, e.g. "2026.12.29 · 10dd2d1" (vite/appVersion.ts).
version_in() { grep -oE '[0-9]{4}\.[0-9]{2}\.[0-9]{2} · [0-9a-f]+\+?' | head -1 || true; }
live_version() { curl -sS -m 20 "$DEPLOY_URL/about" | version_in; }

# Compare every file in dist/ with what the live site sends. Fails if any differs.
compare_live() {
	echo "Comparing $DEPLOY_URL with dist/..."
	local results
	# xargs -P 4 checks four files at a time. Each gets its own small shell, with
	# the file's name as $1. The addresses are the ones nginx uses: about.html is
	# /about, and app.html is what any unknown address gets.
	# A failed download counts as different: its checksum won't match.
	results=$(cd dist && find . -type f ! -name .DS_Store -print0 | xargs -0 -P 4 -n 1 bash -c '
		file="${1#./}"
		case "$file" in
			index.html) address="" ;;
			app.html) address="no-such-page-deploy-check" ;;
			*.html) address="${file%.html}" ;;
			*) address="$file" ;;
		esac
		built=$(shasum -a 256 < "$file")
		live=$(curl -sS -m 60 "$DEPLOY_URL/$address" | shasum -a 256)
		if [ "$built" = "$live" ]; then echo "same /$address"; else echo "DIFFERENT /$address"; fi
	' _)
	echo "   $(grep -c '^same' <<< "$results" || true) of $(wc -l <<< "$results" | tr -d ' ') files are the same"
	if grep '^DIFFERENT' <<< "$results"; then return 1; fi
}

if [ "${1:-}" = "--check" ]; then
	[ -f dist/index.html ] || { echo "There is no dist/ to compare with. Run npm run build first."; exit 1; }
	echo "Live: $(live_version)   dist/: $(version_in < dist/about.html)"
	compare_live
	exit
elif [ $# -gt 0 ]; then
	echo "Unknown option: $1. Usage: bash scripts/deploy.sh [--check]"
	exit 1
fi

# ---------- 1. Is this the code we want live? ----------
branch=$(git rev-parse --abbrev-ref HEAD)
if [ "$branch" != "main" ]; then
	echo "You're on '$branch', not main. Stopping."
	exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
	echo "There are uncommitted changes. Stopping:"
	git status --short
	exit 1
fi
git fetch --quiet origin main
if [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
	echo "This checkout isn't the same as main on GitHub. Run git pull (or push) first. Stopping."
	exit 1
fi

# ---------- 2. Can we upload? ----------
# Asked before the build, so a missing key shows up at once. BatchMode: fail
# instead of asking for a password.
if [ -n "$DEPLOY_HOST" ]; then
	target="$DEPLOY_HOST:$DEPLOY_DIR"
	# %q quotes the folder's name for the shell on the server.
	if ! ssh -o BatchMode=yes -o ConnectTimeout=15 "$DEPLOY_HOST" "test -w $(printf %q "$DEPLOY_DIR") && command -v rsync > /dev/null"; then
		echo "Can't upload to $target. Check that the server accepts this machine's"
		echo "key, that the user can write to the folder, and that rsync is installed there."
		exit 1
	fi
else
	target="$DEPLOY_DIR"
	[ -w "$DEPLOY_DIR" ] || { echo "Can't write to $DEPLOY_DIR."; exit 1; }
fi

# ---------- 3. Build ----------
before=$(live_version)
echo "Live now: ${before:-unknown}"
echo "Building $(git log --oneline -1)"
npm run build
# The API's address is fixed into the build. A local one must never go live.
if ! grep -qE 'Base URL: `https://' dist/contribute.md; then
	echo "This build isn't for an API on https. Check VITE_API_URL in .env. Stopping."
	exit 1
fi

# ---------- 4. Upload ----------
# New pages name new script files, so the order matters: first the scripts and
# images, then the pages. Nobody gets a page whose script isn't there yet.
# -r folders, -t keep dates, -z compress. Old files in assets/ stay on purpose:
# people who have the site open may still need them.
echo
echo "Uploading to $target"
rsync -rtz --exclude .DS_Store --exclude '*.html' dist/ "$target/"
rsync -rtz --exclude .DS_Store dist/ "$target/"

# ---------- 5. Check ----------
echo
if ! compare_live; then
	echo
	echo "Uploaded, but the live site differs from the build."
	echo "It was ${before:-unknown} before. To go back: git revert the change on main and deploy again."
	exit 1
fi
echo "Live now: $(live_version)"
echo "Deploy OK."
