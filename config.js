const config = {
  development: {
    port: 4001,
    clientUrl: 'http://localhost:4000',
    cors: {
      origin: ["http://localhost:3000", "http://127.0.0.1:3000"],
      credentials: true
    },
    logging: true
  },
  
  production: {
    port: process.env.PORT || 4001,
    clientUrl: process.env.CLIENT_URL || '',
    cors: {
      origin: process.env.CLIENT_URL ? [process.env.CLIENT_URL] : true,
      credentials: true
    },
    logging: false
  }
};

const env = process.env.NODE_ENV || 'development';
module.exports = config[env];