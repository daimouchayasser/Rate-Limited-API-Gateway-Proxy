/**
 * Rate-Limited API Gateway Proxy Server
 * Express server with reverse proxy and token bucket rate limiting
 */

const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const redisClient = require('./redisClient');
const RateLimiter = require('./rateLimiter');

class ProxyServer {
  constructor() {
    this.app = express();
    this.port = process.env.PORT || 3000;
    this.rateLimiter = new RateLimiter();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  /**
   * Setup Express middleware
   */
  setupMiddleware() {
    // Security middleware
    this.app.use(helmet());
    
    // CORS middleware
    this.app.use(cors({
      origin: process.env.ALLOWED_ORIGINS?.split(',') || '*',
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key']
    }));

    // Body parsing middleware
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

    // Request logging
    this.app.use((req, res, next) => {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.path} - IP: ${req.ip}`);
      next();
    });
  }

  /**
   * Setup API routes
   */
  setupRoutes() {
    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        redis: redisClient.isReady() ? 'connected' : 'disconnected',
        uptime: process.uptime()
      });
    });

    // Rate limit info endpoint
    this.app.get('/rate-limit/:apiKey', async (req, res) => {
      try {
        const apiKey = req.params.apiKey;
        const info = await this.rateLimiter.getRateLimitInfo(apiKey);
        
        res.json({
          apiKey: apiKey,
          remaining: info.remaining,
          resetTime: new Date(info.resetTime).toISOString(),
          limit: this.rateLimiter.tokenBucket.capacity
        });
      } catch (error) {
        console.error('Error getting rate limit info:', error);
        res.status(500).json({ error: 'Internal server error' });
      }
    });

    // Proxy configuration
    const proxyOptions = {
      target: process.env.TARGET_API_URL || 'https://www.alphavantage.co/query',
      changeOrigin: true,
      pathRewrite: {
        '^/api': '' // Remove /api prefix when forwarding to target
      },
      onProxyReq: (proxyReq, req, res) => {
        // Add target API key if configured
        if (process.env.TARGET_API_KEY) {
          proxyReq.setHeader('apikey', process.env.TARGET_API_KEY);
        }
        
        // Preserve original headers
        Object.keys(req.headers).forEach(key => {
          if (!['host', 'x-forwarded-for', 'x-forwarded-proto'].includes(key.toLowerCase())) {
            proxyReq.setHeader(key, req.headers[key]);
          }
        });

        console.log(`Proxying ${req.method} ${req.path} to ${proxyReq.getHeader('host')}${proxyReq.path}`);
      },
      onProxyRes: (proxyRes, req, res) => {
        // Add CORS headers to response
        proxyRes.headers['Access-Control-Allow-Origin'] = '*';
        proxyRes.headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
        proxyRes.headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-API-Key';
      },
      onError: (err, req, res) => {
        console.error('Proxy error:', err);
        res.status(502).json({
          error: 'Bad Gateway',
          message: 'Unable to connect to target API',
          details: process.env.NODE_ENV === 'development' ? err.message : undefined
        });
      }
    };

    // Apply rate limiting to all API routes
    this.app.use('/api', this.rateLimiter.middleware());
    
    // Proxy all /api/* requests to target API
    this.app.use('/api', createProxyMiddleware(proxyOptions));

    // Root endpoint with usage information
    this.app.get('/', (req, res) => {
      res.json({
        name: 'Rate-Limited API Gateway Proxy',
        version: '1.0.0',
        description: 'A reverse proxy with token bucket rate limiting',
        endpoints: {
          health: '/health',
          rateLimitInfo: '/rate-limit/:apiKey',
          proxy: '/api/*'
        },
        rateLimit: {
          requests: process.env.RATE_LIMIT_REQUESTS || 5,
          window: `${process.env.RATE_LIMIT_WINDOW_MS || 60000}ms`
        },
        usage: {
          example: `${req.protocol}://${req.get('host')}/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=YOUR_API_KEY`
        }
      });
    });

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.method} ${req.originalUrl} not found`,
        availableEndpoints: ['/health', '/rate-limit/:apiKey', '/api/*']
      });
    });
  }

  /**
   * Setup error handling
   */
  setupErrorHandling() {
    // Global error handler
    this.app.use((err, req, res, next) => {
      console.error('Unhandled error:', err);
      
      res.status(err.status || 500).json({
        error: err.name || 'Internal Server Error',
        message: err.message || 'An unexpected error occurred',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
      });
    });

    // Graceful shutdown handlers
    process.on('SIGTERM', this.gracefulShutdown.bind(this));
    process.on('SIGINT', this.gracefulShutdown.bind(this));
    process.on('uncaughtException', (err) => {
      console.error('Uncaught Exception:', err);
      this.gracefulShutdown();
    });
    process.on('unhandledRejection', (reason, promise) => {
      console.error('Unhandled Rejection at:', promise, 'reason:', reason);
    });
  }

  /**
   * Start the server
   */
  async start() {
    try {
      // Connect to Redis first
      await redisClient.connect();
      
      // Start the server
      this.server = this.app.listen(this.port, () => {
        console.log(`🚀 Rate-Limited API Gateway Proxy running on port ${this.port}`);
        console.log(`📊 Health check: http://localhost:${this.port}/health`);
        console.log(`🔗 Proxy endpoint: http://localhost:${this.port}/api/*`);
        console.log(`📈 Rate limit: ${process.env.RATE_LIMIT_REQUESTS || 5} requests per ${process.env.RATE_LIMIT_WINDOW_MS || 60000}ms`);
        console.log(`🎯 Target API: ${process.env.TARGET_API_URL || 'https://www.alphavantage.co/query'}`);
      });
    } catch (error) {
      console.error('Failed to start server:', error);
      process.exit(1);
    }
  }

  /**
   * Graceful shutdown
   */
  async gracefulShutdown() {
    console.log('\n🛑 Shutting down gracefully...');
    
    if (this.server) {
      this.server.close(() => {
        console.log('✅ HTTP server closed');
      });
    }

    await redisClient.disconnect();
    console.log('✅ Redis client disconnected');
    process.exit(0);
  }
}

// Start the server if this file is run directly
if (require.main === module) {
  const server = new ProxyServer();
  server.start();
}

module.exports = ProxyServer;
