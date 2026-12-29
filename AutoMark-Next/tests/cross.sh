set -eu
source env.sh
mkdir -p tests/reference/res
cp -R example logo tests/reference/
cp ../res/AutoMark.js tests/reference/res/
status=0
for b in chromium firefox webkit; do
 for engine in stable candidate; do
  suite=example/examples.test.mjs
  if [ "$engine" = stable ]; then suite="tests/reference/$suite"; fi
  log="reports/$engine-$b.log"
  if ! AUTOMARK_BROWSER="$b" node --test "$suite" >"$log" 2>&1; then
   status=1
  fi
  echo "$engine $b"
  tail -8 "$log"
 done
done
exit "$status"
