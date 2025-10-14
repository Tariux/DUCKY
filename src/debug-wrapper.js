const { init } = require('./auto-instrument');
require('./ui-server'); // Start UI server

// Initialize auto-instrumentation
init();

// Load your app (replace with your entry file)
const app = require('../theProjectPath/entry.js'); // Adjust path

// Cluster manager compatibility
const cluster = require('cluster');
const http = require('http');
if (cluster.isMaster) {
  const numCPUs = require('os').cpus().length;
  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }
  cluster.on('exit', (worker, code, signal) => {
    console.log(`Worker ${worker.process.pid} died with code ${code}, signal ${signal}`);
    cluster.fork();
  });
} else {
  const server = http.createServer(app);
  server.listen(3000, () => console.log(`Worker ${process.pid} on port 3000`));
}