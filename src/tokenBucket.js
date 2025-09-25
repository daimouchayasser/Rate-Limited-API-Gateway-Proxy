/**
 * Token Bucket Algorithm Implementation
 * Implements a token bucket rate limiting algorithm with Redis persistence
 */

class TokenBucket {
  constructor(redisClient, capacity = 5, refillRate = 5, windowMs = 60000) {
    this.redis = redisClient;
    this.capacity = capacity;
    this.refillRate = refillRate; // tokens per window
    this.windowMs = windowMs;
  }

  /**
   * Get the current bucket state from Redis
   * @param {string} key - The API key identifier
   * @returns {Promise<{tokens: number, lastRefill: number}>}
   */
  async getBucketState(key) {
    try {
      const bucketKey = `bucket:${key}`;
      const state = await this.redis.hmget(bucketKey, 'tokens', 'lastRefill');
      
      if (state[0] === null || state[1] === null) {
        // Initialize bucket if it doesn't exist
        return {
          tokens: this.capacity,
          lastRefill: Date.now()
        };
      }

      return {
        tokens: parseFloat(state[0]),
        lastRefill: parseInt(state[1])
      };
    } catch (error) {
      console.error('Error getting bucket state:', error);
      // Return full bucket on error to avoid blocking requests
      return {
        tokens: this.capacity,
        lastRefill: Date.now()
      };
    }
  }

  /**
   * Update the bucket state in Redis
   * @param {string} key - The API key identifier
   * @param {number} tokens - Number of tokens
   * @param {number} lastRefill - Timestamp of last refill
   */
  async setBucketState(key, tokens, lastRefill) {
    try {
      const bucketKey = `bucket:${key}`;
      await this.redis.hmset(bucketKey, {
        tokens: tokens.toString(),
        lastRefill: lastRefill.toString()
      });
      
      // Set expiration to prevent memory leaks (2x the window)
      await this.redis.expire(bucketKey, Math.ceil((this.windowMs * 2) / 1000));
    } catch (error) {
      console.error('Error setting bucket state:', error);
    }
  }

  /**
   * Refill tokens based on time elapsed
   * @param {number} currentTokens - Current token count
   * @param {number} lastRefill - Timestamp of last refill
   * @returns {number} - New token count after refill
   */
  refillTokens(currentTokens, lastRefill) {
    const now = Date.now();
    const timeElapsed = now - lastRefill;
    
    if (timeElapsed < this.windowMs) {
      return currentTokens; // No refill needed yet
    }

    // Calculate how many complete windows have passed
    const windowsElapsed = Math.floor(timeElapsed / this.windowMs);
    const tokensToAdd = windowsElapsed * this.refillRate;
    
    return Math.min(this.capacity, currentTokens + tokensToAdd);
  }

  /**
   * Try to consume a token from the bucket
   * @param {string} key - The API key identifier
   * @returns {Promise<{allowed: boolean, remaining: number, resetTime: number}>}
   */
  async consumeToken(key) {
    try {
      const state = await this.getBucketState(key);
      const now = Date.now();
      
      // Refill tokens based on time elapsed
      const newTokens = this.refillTokens(state.tokens, state.lastRefill);
      const newLastRefill = now;
      
      if (newTokens >= 1) {
        // Token available, consume it
        const remainingTokens = newTokens - 1;
        await this.setBucketState(key, remainingTokens, newLastRefill);
        
        return {
          allowed: true,
          remaining: Math.floor(remainingTokens),
          resetTime: newLastRefill + this.windowMs
        };
      } else {
        // No tokens available
        await this.setBucketState(key, newTokens, newLastRefill);
        
        return {
          allowed: false,
          remaining: Math.floor(newTokens),
          resetTime: newLastRefill + this.windowMs
        };
      }
    } catch (error) {
      console.error('Error consuming token:', error);
      // On error, allow the request to prevent service disruption
      return {
        allowed: true,
        remaining: 0,
        resetTime: Date.now() + this.windowMs
      };
    }
  }

  /**
   * Get current rate limit info without consuming a token
   * @param {string} key - The API key identifier
   * @returns {Promise<{remaining: number, resetTime: number}>}
   */
  async getRateLimitInfo(key) {
    try {
      const state = await this.getBucketState(key);
      const now = Date.now();
      const newTokens = this.refillTokens(state.tokens, state.lastRefill);
      
      return {
        remaining: Math.floor(newTokens),
        resetTime: now + this.windowMs
      };
    } catch (error) {
      console.error('Error getting rate limit info:', error);
      return {
        remaining: 0,
        resetTime: Date.now() + this.windowMs
      };
    }
  }
}

module.exports = TokenBucket;
