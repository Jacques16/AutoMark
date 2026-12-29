set -eu
source env.sh
mkdir -p tests/reference/res
cp -R example logo tests/reference/
cp ../res/AutoMark.js tests/reference/res/
AUTOMARK_BROWSER=chromium AUTOMARK_COVERAGE=reports/coverage-stable.json node --test tests/reference/example/examples.test.mjs > reports/coverage-stable.log
AUTOMARK_BROWSER=chromium AUTOMARK_COVERAGE=reports/coverage-next.json node --test example/examples.test.mjs > reports/coverage-next.log
