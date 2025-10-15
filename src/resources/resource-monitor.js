// ============================================
// FILE: src/resources/resource-monitor.js
// ============================================
const { performance, PerformanceObserver, monitorEventLoopDelay } = require('perf_hooks');

class ResourceMonitor {
  constructor(logger) {
    this.logger = logger;
    this.gcMetrics = new Map();
    this.eventLoopHistogram = null;
    this.init();
  }

  init() {
    this.logger.info('Initializing Resource Monitor for GC and Event Loop');
    
    try {
        this.eventLoopHistogram = monitorEventLoopDelay();
        this.eventLoopHistogram.enable();
    } catch(e) {
        this.logger.warn('Could not monitor Event Loop Delay. Your Node.js version might be too old.', { error: e.message });
    }

    try {
      const obs = new PerformanceObserver((list) => {
        const entry = list.getEntries()[0];
        const kind = entry.kind;
        const kindName = this.getGcKindName(kind);
        
        if (!this.gcMetrics.has(kindName)) {
            this.gcMetrics.set(kindName, { count: 0, totalDuration: 0 });
        }

        const stats = this.gcMetrics.get(kindName);
        stats.count++;
        stats.totalDuration += entry.duration;

        this.logger.debug('GC event captured', { kind: kindName, duration: entry.duration });
      });
      obs.observe({ entryTypes: ['gc'] });
    } catch (e) {
      this.logger.warn('Could not observe GC stats.', { error: e.message });
    }
  }

  getGcKindName(kind) {
    const constants = performance.constants || {};
    // Use hardcoded numeric fallbacks for older Node versions
    switch (kind) {
      case constants.NODE_PERFORMANCE_GC_MINOR || 1: return 'Minor (Scavenge)';
      case constants.NODE_PERFORMANCE_GC_MAJOR || 2: return 'Major (Mark-Sweep-Compact)';
      case constants.NODE_PERFORMANCE_GC_INCREMENTAL || 4: return 'Incremental';
      case constants.NODE_PERFORMANCE_GC_WEAKCB || 8: return 'Weak Callback';
      default: return `Unknown (${kind})`;
    }
  }

  getMetrics() {
    const eventLoop = {};
    if (this.eventLoopHistogram) {
        eventLoop.p99 = this.eventLoopHistogram.percentile(99);
    }
    return { eventLoop, gc: Object.fromEntries(this.gcMetrics) };
  }
}

module.exports = ResourceMonitor;