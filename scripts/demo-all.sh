#!/usr/bin/env bash
# The one command for judges: starts the server, runs the agent demo against it,
# then keeps the server (and dashboard) running until you press Ctrl+C.
set -e
export PORT="${PORT:-3001}"
mkdir -p data
npm run server > data/server.log 2>&1 &
SERVER_PID=$!
trap 'kill $SERVER_PID 2>/dev/null || true' EXIT INT TERM

echo "Starting server on port $PORT..."
for i in $(seq 1 40); do
  if curl -s "http://localhost:$PORT/api/payments" > /dev/null; then break; fi
  sleep 1
  if [ "$i" = "40" ]; then echo "Server did not start. Log:"; cat data/server.log; exit 1; fi
done

npm run demo
echo
echo "Dashboard: http://localhost:$PORT/   (Ctrl+C to stop)"
wait $SERVER_PID
