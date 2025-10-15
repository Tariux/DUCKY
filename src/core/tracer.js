// ============================================
// FILE: src/core/tracer.js
// ============================================
const crypto = require('crypto');

class SpanTracer {
  constructor(logger) {
    this.logger = logger;
    this.spans = new Map();
    this.spanIdCounter = 0;
    this.processId = process.pid;
    this.MAX_SPANS = 500; // Limit the number of spans stored in memory
  }

  startSpan(name, metadata = {}) {
    // Evict oldest span if we're at the limit
    if (this.spans.size >= this.MAX_SPANS) {
      const oldestKey = this.spans.keys().next().value;
      this.spans.delete(oldestKey);
    }
      
    const spanId = `${this.processId}-${++this.spanIdCounter}`;
    const traceId = crypto.randomBytes(8).toString('hex');
    const span = {
      spanId,
      traceId,
      name,
      startTime: Date.now(),
      metadata,
      events: [],
      status: 'running',
      parentSpanId: metadata.parentSpanId || null,
      type: metadata.type || 'custom',
      error: null
    };
    this.spans.set(spanId, span);
    return spanId;
  }

  addEvent(spanId, eventName, eventData = {}) {
    const span = this.spans.get(spanId);
    if (span) {
      span.events.push({
        name: eventName,
        timestamp: Date.now(),
        data: eventData
      });
    }
  }

  endSpan(spanId, status = 'success', result = null) {
    const span = this.spans.get(spanId);
    if (span) {
      span.endTime = Date.now();
      span.duration = span.endTime - span.startTime;
      span.status = status;
      span.result = result;
      if (status === 'error' && result) {
        span.error = { message: result.message, stack: result.stack };
      }
      return span;
    }
  }

  getActiveSpans() {
    return Array.from(this.spans.values()).filter(s => s.status === 'running');
  }

  getRecentSpans(limit = 50) {
    return Array.from(this.spans.values()).slice(-limit).reverse();
  }

  getSpanMetrics() {
    const spans = Array.from(this.spans.values());
    const completedSpans = spans.filter(s => s.status !== 'running' && s.duration);
    const totalDuration = completedSpans.reduce((sum, s) => sum + (s.duration || 0), 0);

    return {
      totalSpans: spans.length,
      activeSpans: spans.filter(s => s.status === 'running').length,
      averageDuration: completedSpans.length > 0 ? totalDuration / completedSpans.length : 0,
      byStatus: {
        success: spans.filter(s => s.status === 'success').length,
        error: spans.filter(s => s.status === 'error').length,
        running: spans.filter(s => s.status === 'running').length
      }
    };
  }
  
  getAllSpans() {
    return Array.from(this.spans.values());
  }
}

module.exports = SpanTracer;
