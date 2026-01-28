// Client-side configuration
const config = {
  socketUrl: (() => {
    // In production (Railway, Heroku, etc.), use the current origin
    if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      return window.location.origin;
    }
    
    // In development, use localhost:4001
    return 'http://localhost:4001';
  })(),
  
  isProduction: window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1'
};

// Export for use in modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = config;
}