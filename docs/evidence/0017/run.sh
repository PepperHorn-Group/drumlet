#!/bin/bash
# run.sh <KEY> <gate> <tag> <script>
cd "$(dirname "$0")"
inf run --projectId 5a3277aa-7b32-4740-9c35-953ddc565798 --env dev --path /crf-admin --silent -- node serve.mjs "$1" "$2" > "serve-$3.log" 2>&1 & P=$!
for i in $(seq 40); do curl -s -o /dev/null http://127.0.0.1:6790/ && break; sleep 0.5; done
timeout 240 node "$4" "$3"; echo "exit $?"
pkill -TERM -f "serve.mjs $1" ; wait $P 2>/dev/null; sleep 1; ss -ltn | grep -E ":679[0-2]" || echo "ports closed"
