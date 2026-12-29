set -eu
source env.sh
node tests/compare.mjs > reports/compare.log
node tests/operations.mjs > reports/operations.log
node tests/counter.mjs
node tests/retention.mjs
node tests/audit.mjs > reports/audit.log
AUTOMARK_COVERAGE=reports/coverage-next.json node --test example/examples.test.mjs >reports/coverage-next.log
node --test prototype/router/router.test.mjs example/router-dashboard/dashboard.test.mjs >reports/router.log
AUTOMARK_EXPERIMENTAL_ROUTER=1 node --test example/examples.test.mjs >reports/experimental.log
