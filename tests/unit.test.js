const assert = require('assert');
const ProcessLogger = require('../src/core/logger');
const SpanTracer = require('../src/core/tracer');
const HandleTracker = require('../src/resources/handle-tracker');

describe('Unit Tests', () => {
  it('ProcessLogger should initialize correctly', () => {
    const logger = new ProcessLogger('test');
    assert(logger.pid === process.pid);
    assert(logger.metrics.errors === 0);
    assert(logger.metrics.requests === 0);
  });

  it('SpanTracer should create spans', () => {
    const logger = new ProcessLogger('test');
    const tracer = new SpanTracer(logger);
    const spanId = tracer.startSpan('test_span', { data: 'test' });
    
    assert(spanId === 1);
    assert(tracer.spans.size === 1);
  });

  it('SpanTracer should add events', () => {
    const logger = new ProcessLogger('test');
    const tracer = new SpanTracer(logger);
    const spanId = tracer.startSpan('test_span');
    tracer.addEvent(spanId, 'test_event', { value: 42 });
    
    const span = tracer.spans.get(spanId);
    assert(span.events.length === 1);
    assert(span.events[0].name === 'test_event');
  });

  it('HandleTracker should track handles', () => {
    const tracker = new HandleTracker();
    const handles = tracker.getHandles();
    
    assert(typeof handles.active_handles === 'number');
    assert(handles.active_handles >= 0);
  });
});