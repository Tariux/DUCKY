// ============================================
// FILE: examples/user-service.js
// ============================================
const express = require('express');
const monitor = require('../src/');

async function startService() {
  // Create your app FIRST
  const app = express();
  app.use(express.json());

  // Initialize monitoring and PASS THE APP INSTANCE
  const mon = await monitor.init({
    name: 'user-service',
    port: 3001,
    autoStart: true,
    app: app // This is the crucial change
  });

  // Your business logic routes
  app.get("/api/users", (req, res) => {
    const startTime = process.hrtime.bigint();
    const spanId = mon.createSpan("GET /api/users");
    try {
      mon.addSpanEvent(spanId, "query_database", { table: "users" });
      
      const users = [
        { id: 1, name: "Alice", email: "alice@example.com" },
        { id: 2, name: "Bob", email: "bob@example.com" }
      ];

      mon.addSpanEvent(spanId, "query_complete", { rowCount: users.length });
      mon.endSpan(spanId, "success", { userCount: users.length });

      res.json(users);
    } catch (error) {
      mon.endSpan(spanId, "error", { message: error.message, stack: error.stack });
      mon.log("error", "Failed to get users", { error: error.message });
      res.status(500).json({ error: "Failed to get users" });
    } finally {
      const endTime = process.hrtime.bigint();
      const duration = Number(endTime - startTime) / 1_000_000; // Convert nanoseconds to milliseconds
      mon.recordTiming(req.method, req.url, duration, res.statusCode);
    }
  });

  app.post("/api/users", (req, res) => {
    const startTime = process.hrtime.bigint();
    const spanId = mon.createSpan("POST /api/users", { userId: req.body.id });
    try {
      mon.addSpanEvent(spanId, "validate_input", { name: req.body.name });
      
      if (!req.body.name || !req.body.email) {
        mon.endSpan(spanId, "error", { reason: "Validation failed" });
        return res.status(400).json({ error: "Missing fields" });
      }

      mon.addSpanEvent(spanId, "insert_database", { name: req.body.name });
      
      const newUser = {
        id: Math.floor(Math.random() * 1000),
        name: req.body.name,
        email: req.body.email
      };

      mon.endSpan(spanId, "success", { userId: newUser.id });
      mon.log("info", "User created", { userId: newUser.id, name: newUser.name });
      res.status(201).json(newUser);
    } catch (error) {
      mon.endSpan(spanId, "error", { message: error.message, stack: error.stack });
      mon.log("error", "Failed to create user", { error: error.message });
      res.status(500).json({ error: "Failed to create user" });
    } finally {
      const endTime = process.hrtime.bigint();
      const duration = Number(endTime - startTime) / 1_000_000; // Convert nanoseconds to milliseconds
      mon.recordTiming(req.method, req.url, duration, res.statusCode);
    }
  });
  
  // A route to generate an unhandled rejection for testing
  app.get("/api/error", (req, res) => {
    const startTime = process.hrtime.bigint();
    const spanId = mon.createSpan("generate_error");
    try {
      Promise.reject(new Error("This is a test unhandled rejection!"));
      res.status(500).json({ message: "Generated a test error." });
    } catch (error) {
      mon.endSpan(spanId, "error", { message: error.message, stack: error.stack });
      mon.log("error", "Failed to generate error", { error: error.message });
      res.status(500).json({ error: "Failed to generate error" });
    } finally {
      const endTime = process.hrtime.bigint();
      const duration = Number(endTime - startTime) / 1_000_000; // Convert nanoseconds to milliseconds
      mon.recordTiming(req.method, req.url, duration, res.statusCode);
    }
  });

  // Health check endpoint for your service
  app.get("/health", (req, res) => {
    const startTime = process.hrtime.bigint();
    const spanId = mon.createSpan("GET /health");
    try {
      res.json({ status: "ok", service: "user-service" });
      mon.endSpan(spanId, "success", { status: "ok" });
    } catch (error) {
      mon.endSpan(spanId, "error", { message: error.message, stack: error.stack });
      mon.log("error", "Health check failed", { error: error.message });
      res.status(500).json({ error: "Health check failed" });
    } finally {
      const endTime = process.hrtime.bigint();
      const duration = Number(endTime - startTime) / 1_000_000; // Convert nanoseconds to milliseconds
      mon.recordTiming(req.method, req.url, duration, res.statusCode);
    }
  });

  // Start your service
  const SERVICE_PORT = process.env.SERVICE_PORT || 3000;
  app.listen(SERVICE_PORT, () => {
    mon.log('info', `User service started on port ${SERVICE_PORT}`, {
      servicePort: SERVICE_PORT,
      monitoringPort: mon.port,
      monitoringUrl: `http://localhost:${mon.port}/diag/health`
    });
  });
}

// Start the service
startService().catch(err => {
  console.error('Failed to start service:', err);
  process.exit(1);
});
