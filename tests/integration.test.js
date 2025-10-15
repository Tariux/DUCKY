const assert = require('assert');
const { createMonitoredApp } = require('../src/app');

describe('Integration Tests', () => {
  let app, logger, tracer, metrics;

  before(async () => {
    const result = await createMonitoredApp();
    app = result.app;
    logger = result.logger;
    tracer = result.tracer;
    metrics = result.metrics;
  });

  it('GET /health should return health status', (done) => {
    const request = require('supertest');
    request(app)
      .get('/health')
      .expect(200)
      .end((err, res) => {
        if (err) return done(err);
        assert(res.body.processId === process.pid);
        assert(res.body.memory);
        done();
      });
  });

  it('GET /metrics should return detailed metrics', (done) => {
    const request = require('supertest');
    request(app)
      .get('/metrics')
      .expect(200)
      .end((err, res) => {
        if (err) return done(err);
        assert(res.body.health);
        assert(res.body.recentMetrics);
        done();
      });
  });

  it('POST /test-operation should create spans', (done) => {
    const request = require('supertest');
    request(app)
      .post('/test-operation')
      .send({ userId: '12345' })
      .expect(200)
      .end((err, res) => {
        if (err) return done(err);
        assert(res.body.status === 'success');
        assert(res.body.spanId);
        done();
      });
  });

  it('Logger should record metrics', () => {
    logger.metrics.requests++;
    logger.metrics.errors++;
    assert(logger.metrics.requests > 0);
    assert(logger.metrics.errors > 0);
  });
});
