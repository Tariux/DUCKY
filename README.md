# 🚀 Microservice Monitoring System

Production-ready monitoring for Node.js microservices.

## Quick Start
```bash
npm install
npm start
```

Visit: http://localhost:3000/health

## API Endpoints

- GET /health - Health status
- GET /metrics - Detailed metrics
- GET /trace - Active traces
- GET /resources - Resource usage
- POST /test-operation - Test operation
- GET /simulate-work/:duration - Simulate work

## Testing
```bash
npm test      # Unit tests
npm run fuzz  # Fuzz test (1000 requests)
```

## Logs

Located in: `logs/YYYY-MM-DDTHH-mm-ss_PID<PID>_<SESSION>/`