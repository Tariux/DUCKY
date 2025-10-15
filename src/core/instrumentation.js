// ============================================
// FILE: src/core/instrumentation.js
// ============================================
class AutoInstrument {
  constructor(logger, tracer, handleTracker, metrics, socketTracker) {
    this.logger = logger;
    this.tracer = tracer;
    this.handleTracker = handleTracker;
    this.metrics = metrics;
    this.socketTracker = socketTracker;

    // Call socket instrumentation methods
    this.socketTracker.instrumentNetServer();
    this.socketTracker.instrumentHttpServer();
    this.socketTracker.instrumentHttpsServer();
    this.socketTracker.instrumentWebSocketServer();
  }

  instrumentFileSystem() {
    const fs = require('fs');
    const logger = this.logger;

    const originalReadFile = fs.readFile;
    fs.readFile = function(...args) {
      logger.metrics.io.reads++;
      const callback = args[args.length - 1];
      const filePath = args[0];
      
      return originalReadFile.call(this, ...args.slice(0, -1), (err, data) => {
        if (err) {
          logger.error('FS readFile error', { path: filePath, error: err.message });
        }
        if (typeof callback === 'function') callback(err, data);
      });
    };

    const originalWriteFile = fs.writeFile;
    fs.writeFile = function(...args) {
      logger.metrics.io.writes++;
      const callback = args[args.length - 1];
      const filePath = args[0];
      
      return originalWriteFile.call(this, ...args.slice(0, -1), (err) => {
        if (err) {
          logger.error('FS writeFile error', { path: filePath, error: err.message });
        }
        if (typeof callback === 'function') callback(err);
      });
    };
  }
  
  instrumentHttp(app) {
    if (!app || typeof app.use !== 'function') {
      this.logger.warn('HTTP instrumentation requires a valid Express app instance.');
      return;
    }

    const logger = this.logger;
    const tracer = this.tracer;

    app.use((req, res, next) => {
      logger.metrics.requests++;
      const startTime = Date.now();
      const spanId = this.tracer.startSpan('http_request', { method: req.method, url: req.url, headers: req.headers, ip: req.ip });

      res.on('finish', () => {
        const duration = Date.now() - startTime;
        const statusCode = res.statusCode;
        const endSpanStatus = statusCode >= 400 ? 'error' : 'success';
        
        this.tracer.endSpan(spanId, endSpanStatus, { statusCode, responseHeaders: res.getHeaders() });

        logger.info(`HTTP ${req.method} ${req.url}`, { statusCode, duration: `${duration}ms` });
        
        // Record timing data to the correct place (the metrics aggregator)
        this.metrics.recordRequestTiming(req.method, req.url, duration, statusCode);
      });

      next();
    });
  }

  instrumentErrors() {
    const logger = this.logger;

    process.on("uncaughtException", (error) => {
      logger.metrics.errors++;
      const activeSpan = this.tracer.getActiveSpans().find(s => s.status === 'running');
      logger.error("Uncaught Exception", {
        message: error.message,
        stack: error.stack,
        name: error.name,
        spanId: activeSpan ? activeSpan.spanId : null,
        traceId: activeSpan ? activeSpan.traceId : null
      });
      if (activeSpan) {
        this.tracer.endSpan(activeSpan.spanId, 'error', { message: error.message, stack: error.stack });
      }
    });

    process.on("unhandledRejection", (reason, promise) => {
      logger.metrics.unhandledRejections++;
      const activeSpan = this.tracer.getActiveSpans().find(s => s.status === 'running');
      logger.error("Unhandled Rejection", {
        reason: reason?.message || String(reason),
        stack: reason?.stack,
        spanId: activeSpan ? activeSpan.spanId : null,
        traceId: activeSpan ? activeSpan.traceId : null
      });
      if (activeSpan) {
        this.tracer.endSpan(activeSpan.spanId, 'error', { message: reason?.message || String(reason), stack: reason?.stack });
      }
    });

    process.on('warning', (warning) => {
      logger.warn('Process Warning', {
        name: warning.name,
        message: warning.message,
        stack: warning.stack
      });
    });
  }
}

module.exports = AutoInstrument;
