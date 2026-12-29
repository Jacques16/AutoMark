# Optional Linux cache fallback. Explicit paths take precedence.
browser_cache="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"
if [ -d "$browser_cache" ]; then
 for binary in chrome-headless-shell firefox pw_run.sh; do
  location=$(find "$browser_cache" -name "$binary" -type f | sort -V | tail -1)
  [ -n "$location" ] || continue
  case "$binary" in
   chrome-headless-shell) export CHROMIUM_PATH="${CHROMIUM_PATH:-$location}";;
   firefox) export FIREFOX_PATH="${FIREFOX_PATH:-$location}";;
   pw_run.sh) export WEBKIT_PATH="${WEBKIT_PATH:-$location}";;
  esac
 done
fi
