const { createMonitoredApp } = require('../src/app');

async function fuzzTest() {
  console.log('🔥 Starting Fuzz Testing...\n');
  
  const { app, logger, metrics } = await createMonitoredApp();
  const request = require('supertest');
  
  const endpoints = [
    { method: 'GET', path: '/health' },
    { method: 'GET', path: '/metrics' },
    { method: 'GET', path: '/trace' },
    { method: 'GET', path: '/resources' },
    { method: 'GET', path: '/simulate-work/50' },
    { method: 'GET', path: '/simulate-work/200' },
    { method: 'POST', path: '/test-operation' }
  ];

  const testCount = 1000;
  let successCount = 0;
  let errorCount = 0;

  console.log(`📊 Sending ${testCount} random requests...\n`);

  for (let i = 0; i < testCount; i++) {
    const endpoint = endpoints[Math.floor(Math.random() * endpoints.length)];
    
    try {
      let req = request(app)[endpoint.method.toLowerCase()](endpoint.path);
      
      if (endpoint.method === 'POST') {
        req = req.send({ userId: `user_${Math.floor(Math.random() * 1000)}` });
      }

      const res = await req;
      
      if (res.status === 200) {
        successCount++;
      } else {
        errorCount++;
      }

      if ((i + 1) % 100 === 0) {
        console.log(`✓ Completed ${i + 1}/${testCount} requests`);
      }
    } catch (err) {
      errorCount++;
    }

    await new Promise(resolve => setTimeout(resolve, Math.random() * 10));
  }

  const health = metrics.getHealthReport();
  
  console.log('\n📈 Fuzz Test Results:');
  console.log(`  Success: ${successCount}/${testCount}`);
  console.log(`  Errors: ${errorCount}/${testCount}`);
  console.log(`  Total Requests: ${health.requests}`);
  console.log(`  Total Errors: ${health.errors}`);
  console.log(`  Promises: Total=${health.promises.total}, Resolved=${health.promises.resolved}, Rejected=${health.promises.rejected}`);
  console.log(`  Memory: ${Math.round(health.memory.heapUsed / 1024 / 1024)} MB`);
  console.log(`  Active Handles: ${health.handles.active_handles}`);

  process.exit(0);
}

if (require.main === module) {
  fuzzTest().catch(err => {
    console.error('Fuzz test failed:', err);
    process.exit(1);
  });
}