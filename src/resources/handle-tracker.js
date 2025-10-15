// ============================================
// FILE: src/resources/handle-tracker.js
// ============================================
class HandleTracker {
  constructor() {
    this.handles = {
      active_handles: 0,
      active_requests: 0,
    };
    this.resourceMap = new Map();
    this.startTracking();
  }

  startTracking() {
    setInterval(() => {
      this.updateHandles();
    }, 5000);
    this.updateHandles(); // Run once on startup
  }

  updateHandles() {
    try {
      const activeRequests = process._getActiveRequests ? process._getActiveRequests().length : 0;
      const activeHandles = process._getActiveHandles ? process._getActiveHandles() : [];
      
      this.handles.active_handles = activeHandles.length;
      this.handles.active_requests = activeRequests;
      
      const newResourceMap = new Map();
      
      // Categorize handles by their constructor name
      for (const handle of activeHandles) {
          const type = handle.constructor.name;
          if (!newResourceMap.has(type)) {
              newResourceMap.set(type, { count: 0, sources: [] });
          }
          const stack = new Error().stack;
          newResourceMap.get(type).count++;
          newResourceMap.get(type).sources.push(stack);
      }
      
      this.resourceMap = newResourceMap;

    } catch (err) {
      console.error('Error tracking handles:', err.message);
    }
  }

  getHandles() {
    return this.handles;
  }

  getResourceMap() {
    // Convert Map to a plain object for JSON serialization
    const obj = {};
    for (const [key, value] of this.resourceMap.entries()) {
      obj[key] = { count: value.count, sources: value.sources.map(s => s.split('\n').slice(1, 5).join('\n')) }; // Limit stack trace depth
    }
    return obj;
  }
}

module.exports = HandleTracker;
