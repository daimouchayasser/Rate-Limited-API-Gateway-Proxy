# Quick Start Guide

## 🚀 Get Running in 5 Minutes

### 1. Install Dependencies
```bash
npm install
```

### 2. Start Redis
```bash
# Using Docker (recommended)
docker run -d -p 6379:6379 --name redis redis:alpine

# Or using Homebrew (macOS)
brew install redis
brew services start redis
```

### 3. Configure Environment
```bash
cp env.example .env
# Edit .env with your Alpha Vantage API key
```

### 4. Start the Server
```bash
# Development mode
npm run dev

# Production mode
npm start
```

### 5. Test the API
```bash
# Health check
curl http://localhost:3000/health

# Test rate limiting
curl "http://localhost:3000/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=YOUR_API_KEY"

# Check rate limit status
curl http://localhost:3000/rate-limit/YOUR_API_KEY
```

## 🐳 Using Docker Compose

```bash
# Set your API key
export TARGET_API_KEY=your_alpha_vantage_api_key

# Start everything
docker-compose up -d

# Check logs
docker-compose logs -f

# Stop everything
docker-compose down
```

## 🧪 Run Tests

```bash
# Make sure server is running first
npm start &

# Run tests
node test/test.js
```

## 📊 What You Get

- **Rate Limiting**: 5 requests per minute per API key
- **Token Bucket**: Efficient algorithm with Redis persistence
- **Health Monitoring**: `/health` endpoint
- **Rate Limit Info**: `/rate-limit/:apiKey` endpoint
- **Proxy**: All `/api/*` requests forwarded to target API
- **HTTP 429**: Proper "Too Many Requests" responses

## 🔧 Configuration

Edit `.env` to customize:
- Rate limits (requests per window)
- Redis connection
- Target API settings
- Server port

## 📈 Monitoring

- Check `/health` for system status
- Monitor logs for rate limiting decisions
- Use `/rate-limit/:apiKey` to check current limits

## 🆘 Troubleshooting

1. **Redis Connection Error**: Make sure Redis is running
2. **502 Bad Gateway**: Check target API URL and key
3. **Rate Limit Not Working**: Verify API key detection

See full README.md for detailed documentation.
