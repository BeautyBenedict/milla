#!/usr/bin/env bash
# One command: start the server, run the demo (real testnet payments), write PROOF.md,
# commit it and push. Uses port 3002 so it does not clash with a server already on 3001.
set -e
export PORT="${PORT:-3002}"
mkdir -p data
npm run server > data/server.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT

echo "Waiting for the server on port $PORT..."
for i in $(seq 1 40); do
  if curl -s "http://localhost:$PORT/api/payments" > /dev/null; then break; fi
  sleep 1
  if [ "$i" = "40" ]; then echo "Server did not start. Log:"; cat data/server.log; exit 1; fi
done

npm run demo
npm run proof

git add PROOF.md
git commit -m "docs: add on-chain proof from a real testnet run" || echo "Nothing new to commit."
git push
echo
echo "ALL DONE. PROOF.md is pushed to GitHub."
