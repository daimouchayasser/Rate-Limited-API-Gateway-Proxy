/**
 * Rate Limiter Middleware
 * Express middleware for rate limiting using token bucket algorithm
 */

const TokenBucket = require('./tokenBucket');
const redisClient = require('./redisClient');

class RateLimiter {
  constructor() {
    this.tokenBucket = new TokenBucket(
      redisClient.getClient(),
      parseInt(process.env.BUCKET_CAPACITY) || 5,
      parseInt(process.env.BUCKET_REFILL_RATE) || 5,
      parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000
    );
  }

  /**
   * Extract API key from request
   * @param {Object} req - Express request object
   * @returns {string} - API key or 'anonymous'
   */
  extractApiKey(req) {
    // Try to get API key from various sources
    const apiKey = 
      req.headers['x-api-key'] ||
      req.headers['authorization']?.replace('Bearer ', '') ||
      req.query.apikey ||
      req.query.api_key ||
      'anonymous';
    
    return apiKey;
  }

  /**
   * Create rate limiting middleware
   * @returns {Function} - Express middleware function
   */
  middleware() {
    return async (req, res, next) => {
      try {
        // Check if Redis is available
        if (!redisClient.isReady()) {
          console.warn('Redis not available, allowing request');
          return next();
        }

        const apiKey = this.extractApiKey(req);
        const result = await this.tokenBucket.consumeToken(apiKey);

        // Set rate limit headers
        res.set({
          'X-RateLimit-Limit': this.tokenBucket.capacity,
          'X-RateLimit-Remaining': result.remaining,
          'X-RateLimit-Reset': new Date(result.resetTime).toISOString()
        });

        if (result.allowed) {
          next();
        } else {
          // Rate limit exceeded
          res.status(429).json({
            error: 'Too Many Requests',
            message: 'Rate limit exceeded. Please try again later.',
            retryAfter: Math.ceil((result.resetTime - Date.now()) / 1000),
            limit: this.tokenBucket.capacity,
            remaining: result.remaining,
            resetTime: new Date(result.resetTime).toISOString()
          });
        }
      } catch (error) {
        console.error('Rate limiter error:', error);
        // On error, allow the request to prevent service disruption
        next();
      }
    };
  }

  /**
   * Get rate limit info for an API key
   * @param {string} apiKey - The API key
   * @returns {Promise<Object>} - Rate limit information
   */
  async getRateLimitInfo(apiKey) {
    try {
      if (!redisClient.isReady()) {
        return {
          remaining: this.tokenBucket.capacity,
          resetTime: Date.now() + this.tokenBucket.windowMs
        };
      }

      return await this.tokenBucket.getRateLimitInfo(apiKey);
    } catch (error) {
      console.error('Error getting rate limit info:', error);
      return {
        remaining: 0,
        resetTime: Date.now() + this.tokenBucket.windowMs
      };
    }
  }
}

module.exports = RateLimiter;
