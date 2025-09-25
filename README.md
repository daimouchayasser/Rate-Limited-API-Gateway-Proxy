# Rate-Limited API Gateway Proxy

A high-performance reverse proxy server built with Node.js and Express that implements rate limiting using the token bucket algorithm. The proxy sits in front of external APIs (like Alpha Vantage) and enforces rate limits with Redis-backed persistence.

## Features

- 🚀 **Token Bucket Algorithm**: Implements efficient rate limiting with configurable capacity and refill rates
- 🔄 **Redis Persistence**: Bucket state persists across server restarts
- 🛡️ **Security**: Built-in CORS, Helmet security headers, and input validation
- 📊 **Monitoring**: Health checks and rate limit status endpoints
- 🔧 **Configurable**: Environment-based configuration for all settings
- 🚦 **HTTP 429**: Proper "Too Many Requests" responses when limits are exceeded
- 📈 **Headers**: Rate limit information in response headers

## Quick Start

### Prerequisites

- Node.js 16+ 
- Redis server
- Target API access (e.g., Alpha Vantage API key)

### Installation

1. **Clone and install dependencies:**
   ```bash
   git clone <repository-url>
   cd Rate-Limited-API-Gateway-Proxy
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp env.example .env
   # Edit .env with your settings
   ```

3. **Start Redis:**
   ```bash
   # Using Docker
   docker run -d -p 6379:6379 redis:alpine
   
   # Or install locally
   # macOS: brew install redis && brew services start redis
   # Ubuntu: sudo apt install redis-server && sudo systemctl start redis
   ```

4. **Start the server:**
   ```bash
   # Development
   npm run dev
   
   # Production
   npm start
   ```

## Configuration

Create a `.env` file with the following variables:

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Target API Configuration
TARGET_API_URL=https://www.alphavantage.co/query
TARGET_API_KEY=your_alpha_vantage_api_key_here

# Rate Limiting Configuration
RATE_LIMIT_REQUESTS=5
RATE_LIMIT_WINDOW_MS=60000
BUCKET_CAPACITY=5
BUCKET_REFILL_RATE=5
```

### Configuration Options

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3000 | Server port |
| `REDIS_HOST` | localhost | Redis server host |
| `REDIS_PORT` | 6379 | Redis server port |
| `REDIS_PASSWORD` | - | Redis password (optional) |
| `TARGET_API_URL` | Alpha Vantage | Target API base URL |
| `TARGET_API_KEY` | - | Target API key |
| `RATE_LIMIT_REQUESTS` | 5 | Max requests per window |
| `RATE_LIMIT_WINDOW_MS` | 60000 | Time window in milliseconds |
| `BUCKET_CAPACITY` | 5 | Token bucket capacity |
| `BUCKET_REFILL_RATE` | 5 | Tokens refilled per window |

## API Endpoints

### Health Check
```http
GET /health
```
Returns server status and Redis connection state.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "redis": "connected",
  "uptime": 123.456
}
```

### Rate Limit Info
```http
GET /rate-limit/:apiKey
```
Get current rate limit status for a specific API key.

**Response:**
```json
{
  "apiKey": "your-api-key",
  "remaining": 3,
  "resetTime": "2024-01-01T00:01:00.000Z",
  "limit": 5
}
```

### Proxy Endpoint
```http
GET /api/*
POST /api/*
PUT /api/*
DELETE /api/*
```
All requests to `/api/*` are proxied to the target API with rate limiting applied.

## Usage Examples

### Basic Proxy Request
```bash
curl "http://localhost:3000/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=YOUR_API_KEY"
```

### With API Key Header
```bash
curl -H "X-API-Key: your-api-key" "http://localhost:3000/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min"
```

### Check Rate Limit Status
```bash
curl "http://localhost:3000/rate-limit/your-api-key"
```

## Rate Limiting

The proxy uses a **token bucket algorithm** with the following characteristics:

- **Capacity**: Maximum number of tokens (requests) allowed
- **Refill Rate**: Number of tokens added per time window
- **Window**: Time period for refill (default: 60 seconds)
- **Persistence**: Bucket state stored in Redis

### Rate Limit Headers

Every response includes rate limit information:

```http
X-RateLimit-Limit: 5
X-RateLimit-Remaining: 3
X-RateLimit-Reset: 2024-01-01T00:01:00.000Z
```

### Rate Limit Exceeded

When the rate limit is exceeded, the server returns:

```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json

{
  "error": "Too Many Requests",
  "message": "Rate limit exceeded. Please try again later.",
  "retryAfter": 45,
  "limit": 5,
  "remaining": 0,
  "resetTime": "2024-01-01T00:01:00.000Z"
}
```

## API Key Detection

The proxy detects API keys from multiple sources (in order of priority):

1. `X-API-Key` header
2. `Authorization: Bearer <token>` header
3. `apikey` query parameter
4. `api_key` query parameter
5. Falls back to `anonymous` if none found

## Error Handling

- **502 Bad Gateway**: Target API unavailable
- **429 Too Many Requests**: Rate limit exceeded
- **404 Not Found**: Invalid endpoint
- **500 Internal Server Error**: Server errors

## Development

### Scripts

```bash
npm start          # Start production server
npm run dev        # Start development server with nodemon
npm test           # Run tests
```

### Project Structure

```
src/
├── server.js          # Main Express server
├── tokenBucket.js     # Token bucket algorithm implementation
├── rateLimiter.js     # Rate limiting middleware
└── redisClient.js     # Redis connection management
```

## Production Deployment

### Docker

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY src/ ./src/
EXPOSE 3000
CMD ["npm", "start"]
```

### Environment Variables

Ensure all required environment variables are set in production:

```bash
export PORT=3000
export NODE_ENV=production
export REDIS_HOST=your-redis-host
export REDIS_PORT=6379
export TARGET_API_URL=https://api.example.com
export TARGET_API_KEY=your-api-key
```

## Monitoring

### Health Checks

Monitor the `/health` endpoint for:
- Server uptime
- Redis connectivity
- Overall system health

### Logs

The server logs:
- Request details (method, path, IP)
- Rate limiting decisions
- Proxy errors
- Redis connection status

## Troubleshooting

### Common Issues

1. **Redis Connection Failed**
   - Check Redis server is running
   - Verify connection settings in `.env`
   - Check network connectivity

2. **Rate Limit Not Working**
   - Verify Redis is connected
   - Check API key detection
   - Review rate limit configuration

3. **Proxy Errors**
   - Verify target API URL
   - Check target API key
   - Review network connectivity

### Debug Mode

Set `NODE_ENV=development` for detailed error messages and stack traces.

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## Support

For issues and questions:
- Check the troubleshooting section
- Review the logs
- Open an issue on GitHub
