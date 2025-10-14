const express = require('express');
const { WebSocketServer } = require('ws');
const fs = require('fs').promises;
const { getTraces } = require('./auto-instrument');

const app = express();
const wss = new WebSocketServer({ port: 8081 });

// Serve logs
app.get('/logs', async (req, res) => {
  try {
    const logs = await fs.readFile('./logs/app.log', 'utf8');
    res.send(logs);
  } catch (err) {
    res.status(500).send('Error reading logs');
  }
});

// Serve traces
app.get('/traces', (req, res) => {
  const traces = getTraces().map(span => ({
    name: span.name,
    attributes: span.attributes,
    status: span.status,
    startTime: span.startTime,
    endTime: span.endTime,
    exceptions: span.exceptions,
  }));
  res.json(traces);
});

// WebSocket for real-time updates
wss.on('connection', (ws) => {
  ws.send(JSON.stringify({ message: 'Connected to debug UI' }));
});

// Broadcast new traces/logs
setInterval(async () => {
  const traces = getTraces().slice(-10); // Last 10 traces
  const logs = await fs.readFile('./logs/app.log', 'utf8').then(data => data.split('\n').slice(-10));
  wss.clients.forEach(client => {
    if (client.readyState === client.OPEN) {
      client.send(JSON.stringify({ traces, logs }));
    }
  });
}, 1000);

app.listen(8080, () => console.log('Debug UI running on http://localhost:8080'));