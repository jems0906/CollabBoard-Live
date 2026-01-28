# CollabBoard Live Deployment Guide

This document provides comprehensive deployment instructions for CollabBoard Live.

## Pre-deployment Validation

Before deploying to any environment, run the validation script to ensure everything is production-ready:

```bash
# Run the validation script
npm run validate

# Or directly
node validate.js
```

**This checks for:**
- ✅ All required files are present
- ✅ Package.json configuration is correct
- ✅ Docker files are valid
- ✅ Dependencies are installed
- ✅ Configuration files are properly set up

**Expected output:** All green checkmarks indicate the project is ready for deployment.

## Local Development

### Quick Start
1. **Install Node.js** (version 14 or higher)
2. **Navigate to project directory**:
   ```bash
   cd "CollabBoard Live"
   ```
3. **Install dependencies**:
   ```bash
   npm install
   ```
4. **Start development server**:
   ```bash
   npm run dev
   ```
5. **Open browser** to `http://localhost:3000`

## Production Deployment

### Option 1: Traditional Server Deployment

#### Prerequisites
- Linux server (Ubuntu 20.04+ recommended)
- Node.js 14+ installed
- Nginx (for reverse proxy)
- PM2 (for process management)

#### Steps
1. **Upload project files** to server:
   ```bash
   scp -r "CollabBoard Live" user@server:/var/www/
   ```

2. **Install dependencies**:
   ```bash
   cd /var/www/CollabBoard\ Live
   npm install --production
   ```

3. **Install PM2**:
   ```bash
   npm install -g pm2
   ```

4. **Start application**:
   ```bash
   pm2 start server/index.js --name "collabboard"
   pm2 save
   pm2 startup
   ```

5. **Configure Nginx** (`/etc/nginx/sites-available/collabboard`):
   ```nginx
   server {
       listen 80;
       server_name your-domain.com;
       
       # Serve client files
       location / {
           root /var/www/CollabBoard\ Live/client;
           try_files $uri $uri/ /index.html;
       }
       
       # Proxy WebSocket connections
       location /socket.io/ {
           proxy_pass http://localhost:3001;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection "upgrade";
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```

6. **Enable site**:
   ```bash
   sudo ln -s /etc/nginx/sites-available/collabboard /etc/nginx/sites-enabled/
   sudo nginx -t
   sudo systemctl restart nginx
   ```

### Option 2: Docker Deployment

#### Dockerfile
```dockerfile
FROM node:16-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install --production

# Copy application files
COPY . .

# Expose port
EXPOSE 3001

# Start application
CMD ["node", "server/index.js"]
```

#### Docker Compose
```yaml
version: '3.8'

services:
  collabboard:
    build: .
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=production
    restart: unless-stopped

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
      - ./client:/usr/share/nginx/html
    depends_on:
      - collabboard
    restart: unless-stopped
```

### Option 3: Cloud Platform Deployment

#### Heroku
1. **Create Heroku app**:
   ```bash
   heroku create your-app-name
   ```

2. **Add Procfile**:
   ```
   web: node server/index.js
   ```

3. **Set environment variables**:
   ```bash
   heroku config:set NODE_ENV=production
   heroku config:set PORT=$PORT
   ```

4. **Deploy**:
   ```bash
   git push heroku main
   ```

#### Vercel
1. **Install Vercel CLI**:
   ```bash
   npm install -g vercel
   ```

2. **Deploy**:
   ```bash
   vercel --prod
   ```

3. **Configure vercel.json**:
   ```json
   {
     "builds": [
       { "src": "server/index.js", "use": "@vercel/node" },
       { "src": "client/**", "use": "@vercel/static" }
     ],
     "routes": [
       { "src": "/socket.io/(.*)", "dest": "/server/index.js" },
       { "src": "/(.*)", "dest": "/client/$1" }
     ]
   }
   ```

## Environment Configuration

### Environment Variables
- `PORT` - Server port (default: 3001)
- `NODE_ENV` - Environment mode (development/production)
- `CLIENT_URL` - Frontend URL (for CORS)
- `REDIS_URL` - Redis connection URL (if using Redis)
- `DATABASE_URL` - Database connection URL (if using database)

### Production Configuration File
Create `config/production.js`:
```javascript
module.exports = {
  port: process.env.PORT || 3001,
  clientUrl: process.env.CLIENT_URL || 'https://your-domain.com',
  redis: {
    url: process.env.REDIS_URL
  },
  database: {
    url: process.env.DATABASE_URL
  },
  cors: {
    origin: process.env.CLIENT_URL || 'https://your-domain.com',
    credentials: true
  }
};
```

## Performance Optimization

### Server-side Optimizations
1. **Enable compression**:
   ```javascript
   const compression = require('compression');
   app.use(compression());
   ```

2. **Add rate limiting**:
   ```javascript
   const rateLimit = require('express-rate-limit');
   const limiter = rateLimit({
     windowMs: 15 * 60 * 1000, // 15 minutes
     max: 100 // limit each IP to 100 requests per windowMs
   });
   app.use(limiter);
   ```

3. **Implement Redis adapter**:
   ```javascript
   const redis = require('socket.io-redis');
   io.adapter(redis({ host: 'localhost', port: 6379 }));
   ```

### Client-side Optimizations
1. **Minify JavaScript** using build tools
2. **Compress images** and assets
3. **Enable browser caching**
4. **Use CDN** for static assets

## Monitoring and Logging

### PM2 Monitoring
```bash
pm2 monit
pm2 logs collabboard
```

### Application Logging
Add to server/index.js:
```javascript
const winston = require('winston');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});
```

### Health Check Endpoint
```javascript
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});
```

## Security Considerations

### HTTPS Configuration
1. **Obtain SSL certificate** (Let's Encrypt recommended)
2. **Update Nginx configuration** for HTTPS
3. **Force HTTPS redirects**
4. **Update client connection** to use WSS

### Security Headers
```javascript
const helmet = require('helmet');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "fonts.googleapis.com"],
      fontSrc: ["'self'", "fonts.gstatic.com"]
    }
  }
}));
```

## Backup and Recovery

### Database Backup (if using database)
```bash
# PostgreSQL
pg_dump collabboard > backup.sql

# MongoDB
mongodump --db collabboard --out backup/
```

### Application Backup
```bash
# Create backup
tar -czf collabboard-backup-$(date +%Y%m%d).tar.gz /var/www/CollabBoard\ Live

# Restore backup
tar -xzf collabboard-backup-YYYYMMDD.tar.gz -C /var/www/
```

## Troubleshooting

### Common Issues
1. **Socket.IO connection failed**: Check CORS settings and server URL
2. **High memory usage**: Implement operation history cleanup
3. **Connection timeouts**: Adjust server timeout settings
4. **Performance issues**: Enable compression and implement caching

### Debug Commands
```bash
# Check server status
pm2 status

# View logs
pm2 logs collabboard --lines 100

# Restart application
pm2 restart collabboard

# Monitor resources
htop
```

## Scaling Considerations

### Horizontal Scaling
1. **Load balancer** configuration
2. **Redis adapter** for Socket.IO
3. **Session affinity** settings
4. **Database clustering**

### Vertical Scaling
1. **Increase server resources**
2. **Optimize Node.js memory settings**
3. **Enable clustering**:
   ```javascript
   const cluster = require('cluster');
   const numCPUs = require('os').cpus().length;

   if (cluster.isMaster) {
     for (let i = 0; i < numCPUs; i++) {
       cluster.fork();
     }
   } else {
     // Start server
   }
   ```

For additional support or questions, please refer to the main README.md file or create an issue in the project repository.