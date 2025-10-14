const { init } = require('../src/auto-instrument');

init()

const express = require('express');
const fetch = require('node-fetch');

const app = express();

// GET /success: Simple successful response
app.get('/success', (req, res) => {
  res.status(200).json({ message: 'Success!' });
});

// GET /error: Throws an error
app.get('/error', (req, res, next) => {
  const err = new Error('Test error');
  throw err;
});

// GET /promise: Tests promise resolve and reject
app.get('/promise', async (req, res) => {
  const resolvePromise = new Promise((resolve) => {
    setTimeout(() => resolve('Promise resolved'), 100);
  });
  
  const rejectPromise = new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('Promise rejected')), 100);
  });

  try {
    const result = await Promise.allSettled([resolvePromise, rejectPromise]);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /outgoing: Makes an outgoing HTTP request
app.get('/outgoing', async (req, res) => {
  try {
    const response = await fetch('https://api.github.com');
    const data = await response.json();
    res.json({ data });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(3333, () => console.log(`Worker ${process.pid} on port 3333`));

module.exports = app;