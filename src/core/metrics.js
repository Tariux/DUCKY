// ============================================
// FILE: src/core/metrics.js
// ============================================
const os = require('os');

class MetricsAggregator {
  constructor(logger, tracer, handleTracker, resourceMonitor) {
    this.logger = logger;
    this.tracer = tracer;
    this.handleTracker = handleTracker;
    this.resourceMonitor = resourceMonitor;
    this.systemMetrics = [];
    this.requestTimings = [];
    this.lastCpuUsage = process.cpuUsage();
    this.lastHrTime = process.hrtime();
  }

  async captureSystemMetrics() {
    const metrics = {
      timestamp: new Date(),
      memory: process.memoryUsage(),
      cpu: this.calculateCpuUsage(),
      uptime: process.uptime(),
      systemLoad: os.loadavg(),
      handles: this.handleTracker.getHandles(),
      resources: this.resourceMonitor.getMetrics()
    };
    
    this.systemMetrics.push(metrics);
    if (this.systemMetrics.length > 100) this.systemMetrics.shift();
    return metrics;
  }

  recordRequestTiming(method, url, duration, statusCode) {
    this.requestTimings.push({ method, url, duration, statusCode, timestamp: new Date() });
    if (this.requestTimings.length > 500) this.requestTimings.shift();
  }

  getHealthReport() {
    return {
      processId: this.logger.pid,
      sessionId: this.logger.sessionId,
      uptime: Date.now() - this.logger.startTime.getTime(),
      memory: process.memoryUsage(),
      requests: this.logger.metrics.requests,
      errors: this.logger.metrics.errors,
      unhandledRejections: this.logger.metrics.unhandledRejections,
      warnings: this.logger.metrics.warnings,
      io: this.logger.metrics.io,
      handles: this.handleTracker.getHandles(),
      systemLoad: os.loadavg(),
      cpu: this.calculateCpuUsage(),
      resources: this.resourceMonitor.getMetrics()
    };
  }

  getDetailedMetrics() {
    return {
      health: this.getHealthReport(),
      recentMetrics: this.systemMetrics.slice(-20),
      requestTimings: this.requestTimings.slice(-50),
      traces: this.tracer.getRecentSpans(50)
    };
  }

  calculateCpuUsage() {
    const now = process.hrtime();
    const cpu = process.cpuUsage();

    const elapsedTime = (now[0] - this.lastHrTime[0]) * 1e9 + (now[1] - this.lastHrTime[1]); // nanoseconds
    const elapsedUser = cpu.user - this.lastCpuUsage.user; // microseconds
    const elapsedSystem = cpu.system - this.lastCpuUsage.system; // microseconds

    this.lastHrTime = now;
    this.lastCpuUsage = cpu;

    const percentage = (100 * (elapsedUser + elapsedSystem) / (elapsedTime / 1000)).toFixed(2);
    return { currentLoad: parseFloat(percentage), user: elapsedUser, system: elapsedSystem };
  }

  getSystemMetrics() {
    const latestMetrics = this.systemMetrics[this.systemMetrics.length - 1];
    if (!latestMetrics) {
      return { memory: process.memoryUsage(), cpu: { currentLoad: 0 }, systemLoad: os.loadavg(), totalMemory: os.totalmem(), freeMemory: os.freemem() };
    }
    return {
      timestamp: latestMetrics.timestamp,
      memory: latestMetrics.memory,
      cpu: latestMetrics.cpu,
      uptime: latestMetrics.uptime,
      systemLoad: latestMetrics.systemLoad,
      handles: latestMetrics.handles,
      resources: latestMetrics.resources,
      totalMemory: os.totalmem(),
      freeMemory: os.freemem()
    };
  }
}

module.exports = MetricsAggregator;
