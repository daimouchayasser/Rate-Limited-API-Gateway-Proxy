/**
 * Simple test script for the Rate-Limited API Gateway Proxy
 * Run with: node test/test.js
 */

const http = require('http');

const BASE_URL = 'http://localhost:3000';
const TEST_API_KEY = 'test-api-key-123';

// Test configuration
const tests = [
  {
    name: 'Health Check',
    method: 'GET',
    path: '/health',
    expectedStatus: 200
  },
  {
    name: 'Rate Limit Info',
    method: 'GET',
    path: `/rate-limit/${TEST_API_KEY}`,
    expectedStatus: 200
  },
  {
    name: 'Root Endpoint',
    method: 'GET',
    path: '/',
    expectedStatus: 200
  }
];

// Rate limiting tests
const rateLimitTests = [
  {
    name: 'Rate Limit Test 1',
    method: 'GET',
    path: `/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=${TEST_API_KEY}`,
    expectedStatus: [200, 502] // 200 for success, 502 if target API is not available
  },
  {
    name: 'Rate Limit Test 2',
    method: 'GET',
    path: `/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=${TEST_API_KEY}`,
    expectedStatus: [200, 502]
  },
  {
    name: 'Rate Limit Test 3',
    method: 'GET',
    path: `/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=${TEST_API_KEY}`,
    expectedStatus: [200, 502]
  },
  {
    name: 'Rate Limit Test 4',
    method: 'GET',
    path: `/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=${TEST_API_KEY}`,
    expectedStatus: [200, 502]
  },
  {
    name: 'Rate Limit Test 5',
    method: 'GET',
    path: `/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=${TEST_API_KEY}`,
    expectedStatus: [200, 502]
  },
  {
    name: 'Rate Limit Test 6 (Should be 429)',
    method: 'GET',
    path: `/api/query?function=TIME_SERIES_INTRADAY&symbol=IBM&interval=5min&apikey=${TEST_API_KEY}`,
    expectedStatus: 429
  }
];

function makeRequest(method, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const jsonData = data ? JSON.parse(data) : {};
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            data: jsonData
          });
        } catch (e) {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            data: data
          });
        }
      });
    });

    req.on('error', (err) => {
      reject(err);
    });

    req.end();
  });
}

async function runTest(test) {
  try {
    console.log(`\n🧪 Running: ${test.name}`);
    const result = await makeRequest(test.method, test.path);
    
    const expectedStatuses = Array.isArray(test.expectedStatus) ? test.expectedStatus : [test.expectedStatus];
    const statusMatch = expectedStatuses.includes(result.statusCode);
    
    console.log(`   Status: ${result.statusCode} ${statusMatch ? '✅' : '❌'}`);
    console.log(`   Expected: ${expectedStatuses.join(' or ')}`);
    
    if (result.headers['x-ratelimit-remaining'] !== undefined) {
      console.log(`   Rate Limit Remaining: ${result.headers['x-ratelimit-remaining']}`);
    }
    
    if (result.statusCode === 429) {
      console.log(`   Rate Limited: ${result.data.message || 'Rate limit exceeded'}`);
    }
    
    if (result.data && typeof result.data === 'object') {
      console.log(`   Response: ${JSON.stringify(result.data, null, 2).substring(0, 200)}...`);
    }
    
    return statusMatch;
  } catch (error) {
    console.log(`   Error: ${error.message} ❌`);
    return false;
  }
}

async function runAllTests() {
  console.log('🚀 Starting Rate-Limited API Gateway Proxy Tests');
  console.log('=' .repeat(50));
  
  let passed = 0;
  let total = 0;
  
  // Run basic tests
  console.log('\n📋 Basic Tests:');
  for (const test of tests) {
    total++;
    if (await runTest(test)) {
      passed++;
    }
  }
  
  // Wait a moment before rate limit tests
  console.log('\n⏳ Waiting 2 seconds before rate limit tests...');
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // Run rate limiting tests
  console.log('\n🚦 Rate Limiting Tests:');
  for (const test of rateLimitTests) {
    total++;
    if (await runTest(test)) {
      passed++;
    }
    
    // Small delay between requests
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  // Summary
  console.log('\n' + '=' .repeat(50));
  console.log(`📊 Test Results: ${passed}/${total} passed`);
  
  if (passed === total) {
    console.log('🎉 All tests passed!');
  } else {
    console.log('⚠️  Some tests failed. Check the server logs.');
  }
  
  console.log('\n💡 Tips:');
  console.log('   - Make sure the server is running on port 3000');
  console.log('   - Ensure Redis is running and accessible');
  console.log('   - Check that the target API is configured correctly');
}

// Run tests if this file is executed directly
if (require.main === module) {
  runAllTests().catch(console.error);
}

module.exports = { runAllTests, makeRequest };
