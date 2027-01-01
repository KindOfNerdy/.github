#!/bin/sh
# Runs the tests of a card: card-tests/run.sh <folder of the card> [playwright options]
set -e
bench=$(cd "$(dirname "$0")" && pwd)
CARD_DIR=$(cd "$1" && pwd)
export CARD_DIR
shift
[ -d "$bench/node_modules" ] || (cd "$bench" && npm ci --no-audit --no-fund)
mkdir -p "$bench/node_modules/card-tests"
echo 'module.exports = require("../..");' >"$bench/node_modules/card-tests/index.js"
export NODE_PATH="$bench/node_modules"
cd "$bench"
exec npx playwright test "$@"
