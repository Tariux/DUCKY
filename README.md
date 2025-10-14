# Debug Tool

Zero-config auto-instrumentation with a web UI for Node.js HTTP/HTTPS servers.

## Setup
1. Install: `npm install`
2. Add `require('debug-tool')` at the top of your entry file.
3. Run: `npm start`
4. View UI: `http://localhost:8080/logs` or `http://localhost:8080/traces`
5. Real-time updates: WebSocket at `ws://localhost:8081`

## Features
- Auto-instruments HTTP/HTTPS servers, outgoing requests, promises, and errors.
- Logs to `./logs/app.log`.
- In-memory traces for speed.
- Web UI for logs and traces.
- Cluster-compatible.

## Output
- Logs: `./logs/app.log` and `http://localhost:8080/logs`
- Traces: `http://localhost:8080/traces`
- Real-time: WebSocket at `ws://localhost:8081`