#!/bin/sh
# Shared spike checker. Same check for the three technologies.
# Usage: ./spikes/check.sh [port]   (default 8080)

PORT="${1:-8080}"
URL="http://localhost:${PORT}/ping"
EXPECTED='{"status":"ok"}'

printf 'GET %s\n' "$URL"

BODY=$(curl --silent --show-error --max-time 5 "$URL" 2>&1)
STATUS=$?

if [ "$STATUS" -ne 0 ]; then
    printf 'FAIL: could not reach the server (curl exit %s)\n%s\n' "$STATUS" "$BODY"
    exit 1
fi

if [ "$BODY" = "$EXPECTED" ]; then
    printf 'PASS: body is exactly %s\n' "$EXPECTED"
    exit 0
fi

printf 'FAIL: body does not match.\n  expected: %s\n  got:      %s\n' "$EXPECTED" "$BODY"
exit 1
