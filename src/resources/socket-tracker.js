// ============================================
// FILE: src/core/socket-tracker.js
// ============================================
const net = require("net");
const http = require("http");
const https = require("https");
const WebSocket = require("ws");

class SocketTracker {
  constructor(logger) {
    this.logger = logger;
    this.servers = new Map(); // Map<serverInstance, { type, port, stack, connections }>
    this.connections = new Map(); // Map<connectionInstance, { server, stack }>

    this.instrumentNetServer();
    this.instrumentHttpServer();
    this.instrumentHttpsServer();
    this.instrumentWebSocketServer();
  }

  instrumentNetServer() {
    const self = this;
    const originalListen = net.Server.prototype.listen;

    net.Server.prototype.listen = function(...args) {
      const server = this;
      const stack = new Error().stack; // Capture stack trace at creation
      const port = typeof args[0] === 'number' ? args[0] : (args[0] && args[0].port);

      self.servers.set(server, { type: 'net', port, stack, connections: new Set() });
      self.logger.debug('Instrumented net.Server.listen', { port, stack: stack.split('\n')[2] });

      server.on('connection', (socket) => {
        self.servers.get(server).connections.add(socket);
        self.connections.set(socket, { server: server, stack: new Error().stack });
        self.logger.debug('Net server connection established', { port, remoteAddress: socket.remoteAddress });

        socket.on('close', () => {
          self.servers.get(server).connections.delete(socket);
          self.connections.delete(socket);
          self.logger.debug('Net server connection closed', { port, remoteAddress: socket.remoteAddress });
        });

        socket.on('error', (err) => {
          self.logger.error('Net server socket error', { port, remoteAddress: socket.remoteAddress, error: err.message });
        });
      });

      server.on('close', () => {
        self.servers.delete(server);
        self.logger.debug('Net server closed', { port });
      });

      return originalListen.apply(this, args);
    };
  }

  instrumentHttpServer() {
    const self = this;
    const originalListen = http.Server.prototype.listen;

    http.Server.prototype.listen = function(...args) {
      const server = this;
      const stack = new Error().stack; // Capture stack trace at creation
      const port = typeof args[0] === 'number' ? args[0] : (args[0] && args[0].port);

      self.servers.set(server, { type: 'http', port, stack, connections: new Set() });
      self.logger.debug('Instrumented http.Server.listen', { port, stack: stack.split('\n')[2] });

      server.on('connection', (socket) => {
        self.servers.get(server).connections.add(socket);
        self.connections.set(socket, { server: server, stack: new Error().stack });
        self.logger.debug('HTTP server connection established', { port, remoteAddress: socket.remoteAddress });

        socket.on('close', () => {
          self.servers.get(server).connections.delete(socket);
          self.connections.delete(socket);
          self.logger.debug('HTTP server connection closed', { port, remoteAddress: socket.remoteAddress });
        });

        socket.on('error', (err) => {
          self.logger.error('HTTP server socket error', { port, remoteAddress: socket.remoteAddress, error: err.message });
        });
      });

      server.on('close', () => {
        self.servers.delete(server);
        self.logger.debug('HTTP server closed', { port });
      });

      return originalListen.apply(this, args);
    };
  }

  instrumentHttpsServer() {
    const self = this;
    const originalListen = https.Server.prototype.listen;

    https.Server.prototype.listen = function(...args) {
      const server = this;
      const stack = new Error().stack; // Capture stack trace at creation
      const port = typeof args[0] === 'number' ? args[0] : (args[0] && args[0].port);

      self.servers.set(server, { type: 'https', port, stack, connections: new Set() });
      self.logger.debug('Instrumented https.Server.listen', { port, stack: stack.split('\n')[2] });

      server.on('connection', (socket) => {
        self.servers.get(server).connections.add(socket);
        self.connections.set(socket, { server: server, stack: new Error().stack });
        self.logger.debug('HTTPS server connection established', { port, remoteAddress: socket.remoteAddress });

        socket.on('close', () => {
          self.servers.get(server).connections.delete(socket);
          self.connections.delete(socket);
          self.logger.debug('HTTPS server connection closed', { port, remoteAddress: socket.remoteAddress });
        });

        socket.on('error', (err) => {
          self.logger.error('HTTPS server socket error', { port, remoteAddress: socket.remoteAddress, error: err.message });
        });
      });

      server.on('close', () => {
        self.servers.delete(server);
        self.logger.debug('HTTPS server closed', { port });
      });

      return originalListen.apply(this, args);
    };
  }

  instrumentWebSocketServer() {
    const self = this;
    const originalCtor = WebSocket.Server;

    WebSocket.Server = function(...args) {
      const wss = new originalCtor(...args);
      const stack = new Error().stack; // Capture stack trace at creation
      const port = wss.options.port || (wss.options.server && wss.options.server.address() ? wss.options.server.address().port : null);

      self.servers.set(wss, { type: 'websocket', port, stack, connections: new Set() });
      self.logger.debug('Instrumented WebSocket.Server', { port, stack: stack.split('\n')[2] });

      wss.on('connection', (ws, req) => {
        self.servers.get(wss).connections.add(ws);
        self.connections.set(ws, { server: wss, stack: new Error().stack });
        self.logger.debug('WebSocket client connected', { port, remoteAddress: req.socket.remoteAddress });

        ws.on('close', () => {
          self.servers.get(wss).connections.delete(ws);
          self.connections.delete(ws);
          self.logger.debug('WebSocket client disconnected', { port, remoteAddress: req.socket.remoteAddress });
        });

        ws.on('error', (err) => {
          self.logger.error('WebSocket error', { port, remoteAddress: req.socket.remoteAddress, error: err.message });
        });
      });

      wss.on('close', () => {
        self.servers.delete(wss);
        self.logger.debug('WebSocket server closed', { port });
      });

      return wss;
    };
    Object.setPrototypeOf(WebSocket.Server, originalCtor);
  }

  getServers() {
    const serverData = [];
    for (const [server, data] of this.servers.entries()) {
      serverData.push({
        type: data.type,
        port: data.port,
        creationStack: data.stack,
        activeConnections: data.connections.size,
      });
    }
    return serverData;
  }

  getConnections() {
    const connectionData = [];
    for (const [conn, data] of this.connections.entries()) {
      connectionData.push({
        type: data.server.type || 'unknown',
        remoteAddress: conn.remoteAddress,
        remotePort: conn.remotePort,
        creationStack: data.stack,
      });
    }
    return connectionData;
  }
}

module.exports = SocketTracker;
