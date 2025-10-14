const { NodeSDK } = require('@opentelemetry/sdk-node');
const { HttpInstrumentation } = require('@opentelemetry/instrumentation-http');
const { InMemorySpanExporter, SimpleSpanProcessor } = require('@opentelemetry/sdk-trace-base');
const pino = require('pino');
const fs = require('fs').promises;
const { trace } = require('@opentelemetry/api');

// In-memory exporter for traces
const memoryExporter = new InMemorySpanExporter();

// Logger with file output
const logger = pino({ level: 'info' }, pino.destination('./logs/app.log'));

// Initialize OpenTelemetry SDK with auto-instrumentation
const sdk = new NodeSDK({
  traceExporter: memoryExporter,
  instrumentations: [new HttpInstrumentation()],
});
sdk.start();

// Capture errors without overriding Error.prototype
const originalCaptureStackTrace = Error.captureStackTrace;
Error.captureStackTrace = function (obj, fn) {
  originalCaptureStackTrace(obj, fn);
  const tracer = trace.getTracer('error-monitor');
  const span = tracer.startSpan('error');
  span.setAttribute('error.message', obj.message);
  span.setAttribute('error.stack', obj.stack);
  span.end();
  logger.error({ error: obj.message, stack: obj.stack }, 'Error captured');
};

// Instrument Promise
const OriginalPromise = Promise;
Promise = class extends OriginalPromise {
  constructor(executor) {
    const tracer = trace.getTracer('promise-monitor');
    const span = tracer.startSpan('promise');
    
    super((resolve, reject) => {
      executor(
        (value) => {
          span.setAttribute('promise.state', 'resolved');
          span.end();
          logger.info({ value }, 'Promise resolved');
          resolve(value);
        },
        (reason) => {
          span.setAttribute('promise.state', 'rejected');
          span.recordException(reason);
          span.end();
          logger.error({ error: reason.message, stack: reason.stack }, 'Promise rejected');
          reject(reason);
        }
      );
    });
  }
};

// Log outgoing requests
const originalFetch = global.fetch;
global.fetch = async (url, options) => {
  const span = trace.getTracer('io-monitor').startSpan(`HTTP OUT ${url}`);
  try {
    const response = await originalFetch(url, options);
    span.setAttribute('http.status_code', response.status);
    span.end();
    logger.info({ url, status: response.status }, 'Outgoing request');
    return response;
  } catch (err) {
    span.recordException(err);
    span.setStatus({ code: 2, message: err.message });
    span.end();
    throw err;
  }
};

// Expose traces for UI
const getTraces = () => memoryExporter.getFinishedSpans();

module.exports = { init: () => console.log('Auto-instrumentation initialized'), getTraces };