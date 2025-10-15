// ============================================
// FILE: src/core/logger.js
// ============================================
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

class ProcessLogger {
  constructor(processName = 'app') {
    this.pid = process.pid;
    this.processName = processName;
    this.startTime = new Date();
    this.sessionId = crypto.randomBytes(8).toString('hex');
    this.logsDir = path.join(process.cwd(), 'logs', this.formatTimestamp(this.startTime, true));
    this.initializeLogDirectory();
    this.metrics = {
      requests: 0,
      errors: 0,
      unhandledRejections: 0,
      warnings: 0,
      io: { reads: 0, writes: 0 },
      critical: 0,
    };
  }

  formatTimestamp(date, isDir = false) {
    const pad = (n) => String(n).padStart(2, '0');
    const d = date || new Date();
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hour = pad(d.getHours());
    const min = pad(d.getMinutes());
    const sec = pad(d.getSeconds());
    
    return isDir
      ? `${year}-${month}-${day}T${hour}-${min}-${sec}_PID${this.pid}_${this.sessionId}`
      : `${year}-${month}-${day}T${hour}:${min}:${sec}.${String(d.getMilliseconds()).padStart(3, '0')}`;
  }

  async initializeLogDirectory() {
    try {
      await fs.mkdir(this.logsDir, { recursive: true });
    } catch (err) {
      console.error('Failed to create logs directory:', err);
    }
  }

  async writeLog(level, message, data = {}, context = {}) {
    const timestamp = this.formatTimestamp();
    const logEntry = {
      timestamp,
      level,
      processId: this.pid,
      message,
      data,
      context
    };

    if (level === 'warn') this.metrics.warnings++;
    if (level === 'critical') this.metrics.critical++;

    const textLog = `[${timestamp}] [${level.toUpperCase()}] [PID:${this.pid}] ${message}\n${JSON.stringify(data, null, 2)}\n\n`;
    
    const jsonLogPath = path.join(this.logsDir, `${level}.json`);
    const textLogPath = path.join(this.logsDir, `${level}.log`);

    try {
      await fs.appendFile(textLogPath, textLog);
      await fs.appendFile(jsonLogPath, JSON.stringify(logEntry) + '\n');
    } catch (err) {
      console.error('Failed to write log:', err);
    }
    
    // Only log non-debug messages to the console to reduce noise.
    if (level !== 'debug') {
        console.log(textLog.trim());
    }

    return logEntry;
  }
  
  async readLogs(limit = 100) {
    const logFiles = ['info.json', 'error.json', 'warn.json', 'debug.json', 'critical.json'];
    let allLogs = [];
    for (const file of logFiles) {
        try {
            const filePath = path.join(this.logsDir, file);
            const content = await fs.readFile(filePath, 'utf-8').catch(err => {
                if (err.code === 'ENOENT') return '';
                throw err;
            });
            if (content) {
                allLogs = allLogs.concat(content.trim().split('\n').map(line => JSON.parse(line)));
            }
        } catch (err) {
            console.error(`Failed to read log file ${file}:`, err);
        }
    }
    allLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    return allLogs.slice(0, limit);
  }

  info(message, data = {}, context = {}) { return this.writeLog('info', message, data, context); }
  error(message, data = {}, context = {}) { return this.writeLog('error', message, data, context); }
  warn(message, data = {}, context = {}) { return this.writeLog('warn', message, data, context); }
  debug(message, data = {}, context = {}) { return this.writeLog('debug', message, data, context); }
  critical(message, data = {}, context = {}) { return this.writeLog("critical", message, data, context); }

  getMetrics() {
    return this.metrics;
  }
}

module.exports = ProcessLogger;
