// ============================================
// FILE: src/app.js
// ============================================
const express = require('express');
const WebSocket = require('ws');
const ProcessLogger = require('./core/logger');
const SpanTracer = require('./core/tracer');
const AutoInstrument = require('./core/instrumentation');
const MetricsAggregator = require('./core/metrics');
const HandleTracker = require('./resources/handle-tracker');
const ResourceMonitor = require("./resources/resource-monitor");
const SocketTracker = require("./resources/socket-tracker");

let globalMonitor = null;

class Monitor {
  constructor() {
    this.logger = null;
    this.tracer = null;
    this.handleTracker = null;
    this.instrument = null;
    this.metrics = null;
    this.resourceMonitor = null;
    this.socketTracker = null;
    this.app = null;
    this.server = null;
    this.wss = null;
    this.port = 3001;
  }

  async initialize(options = {}) {
    this.port = options.port || 3001;

    this.logger = new ProcessLogger(options.name || 'app');
    this.tracer = new SpanTracer(this.logger);
    this.handleTracker = new HandleTracker();
    this.resourceMonitor = new ResourceMonitor(this.logger);
    this.socketTracker = new SocketTracker(this.logger);
    this.metrics = new MetricsAggregator(this.logger, this.tracer, this.handleTracker, this.resourceMonitor);
    
    // Pass the new 'this.metrics' instance to the instrumenter
    this.instrument = new AutoInstrument(this.logger, this.tracer, this.handleTracker, this.metrics, this.socketTracker);

    this.instrument.instrumentFileSystem();
    this.instrument.instrumentErrors();

    if (options.app) {
      this.instrument.instrumentHttp(options.app);
    }

    this.app = express();
    this.app.use(express.json());
    this.app.use((req, res, next) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
      next();
    });

    this.setupRoutes();

    setInterval(async () => {
      await this.metrics.captureSystemMetrics();
    }, 5000);

    if (options.autoStart !== false) {
      this.start();
    }

    this.setupWebSocket();

    this.logger.info('Monitor initialized', { processId: this.logger.pid, port: this.port });
    return this;
  }

  setupRoutes() {
    this.app.get('/diag/health', (req, res) => res.json(this.metrics.getHealthReport()));
    this.app.get('/diag/metrics', (req, res) => res.json(this.metrics.getDetailedMetrics()));
    this.app.get('/diag/trace', (req, res) => res.json(this.tracer.getRecentSpans(50)));
    this.app.get('/diag/resources', (req, res) => res.json({ handles: this.handleTracker.getHandles(), resourceMap: this.handleTracker.getResourceMap(), advanced: this.resourceMonitor.getMetrics() }));
    this.app.get('/diag/logs', async (req, res) => res.json(await this.logger.readLogs(100)));
    this.app.get("/diag/info", (req, res) => res.json({ processId: this.logger.pid, sessionId: this.logger.sessionId, processName: this.logger.processName, uptime: Date.now() - this.logger.startTime.getTime(), logsDir: this.logger.logsDir, startTime: this.logger.startTime, systemMetrics: this.metrics.getSystemMetrics(), logMetrics: this.logger.getMetrics(), socketServers: this.socketTracker.getServers(), socketConnections: this.socketTracker.getConnections() }));
  }

  start() {
    if (!this.server) {
      this.server = this.app.listen(this.port, () => {
        this.logger.info(`Monitoring server started on port ${this.port}`, {
          diagnosticsUrl: `http://localhost:${this.port}/diag/health`
        });
      });
    }
  }

  stop() {
    if (this.server) {
      this.server.close(() => {
        this.logger.info('Monitoring server stopped');
        if (this.wss) {
          this.wss.close();
        }
      });
    }
  }

  createSpan(name, metadata = {}) { return this.tracer.startSpan(name, metadata); }
  addSpanEvent(spanId, eventName, data = {}) { this.tracer.addEvent(spanId, eventName, data); }
  endSpan(spanId, status = 'success', result = null) { return this.tracer.endSpan(spanId, status, result); }
  recordTiming(method, url, duration, statusCode) { this.metrics.recordRequestTiming(method, url, duration, statusCode); }
  log(level, message, data = {}) { return this.logger[level](message, data); }

  setupWebSocket() {
    this.wss = new WebSocket.Server({ server: this.server });

    this.wss.on('connection', ws => {
      this.logger.info('WebSocket client connected');

      ws.on('message', message => {
        this.logger.debug(`Received WebSocket message: ${message}`);
        // Handle incoming messages if needed
      });

      ws.on('close', () => {
        this.logger.info('WebSocket client disconnected');
      });

      ws.on('error', error => {
        this.logger.error('WebSocket error', { error: error.message });
      });
    });

    // Broadcast metrics periodically
    setInterval(async () => {
      if (this.wss.clients.size > 0) {
        const metrics = {
          health: this.metrics.getHealthReport(),
          detailedMetrics: this.metrics.getDetailedMetrics(),
          spans: this.tracer.getRecentSpans(50),
          resources: { handles: this.handleTracker.getHandles(), resourceMap: this.handleTracker.getResourceMap(), advanced: this.resourceMonitor.getMetrics() },
          logs: await this.logger.readLogs(100),
          info: { processId: this.logger.pid, sessionId: this.logger.sessionId, processName: this.logger.processName, uptime: Date.now() - this.logger.startTime.getTime(), logsDir: this.logger.logsDir, startTime: this.logger.startTime, systemMetrics: this.metrics.getSystemMetrics(), logMetrics: this.logger.getMetrics(), socketServers: this.socketTracker.getServers(), socketConnections: this.socketTracker.getConnections() }
        };
        this.wss.clients.forEach(client => {
          if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(metrics));
          }
        });
      }
    }, 2000); // Send updates every 2 seconds
  }
}

async function init(options = {}) {
  if (!globalMonitor) {
    globalMonitor = new Monitor();
    await globalMonitor.initialize(options);
  }
  return globalMonitor;
}

function getInstance() {
  if (!globalMonitor) {
    throw new Error('Monitor not initialized. Call init() first.');
  }
  return globalMonitor;
}

module.exports = { init, getInstance, Monitor };
