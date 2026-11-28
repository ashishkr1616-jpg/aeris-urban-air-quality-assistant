import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { RateLimiter } from '../src/index.js';

const ORIGIN = 'https://ashishkr1616-jpg.github.io';
const validBody = {
  system: 'You are a helpful air-quality assistant.',
  messages: [{ role: 'user', content: 'How can I reduce exposure today?' }]
};

function environment(overrides = {}) {
  return {
    OPENROUTER_API_KEY: 'test-only-secret',
    OPENROUTER_MODEL: 'openrouter/free',
    RATE_LIMITER: {
      idFromName: name => name,
      get: () => ({ fetch: async () => new Response(null, { status: 204 }) })
    },
    ...overrides
  };
}

async function invoke(body, upstream, options = {}) {
  const originalFetch = globalThis.fetch;
  let upstreamCalls = 0;
  globalThis.fetch = async () => {
    upstreamCalls += 1;
    return upstream;
  };
  try {
    const request = new Request('https://worker.test/chat', {
      method: options.method || 'POST',
      headers: {
        Origin: options.origin || ORIGIN,
        'Content-Type': 'application/json'
      },
      body: options.method === 'GET' || options.method === 'OPTIONS' ? undefined : JSON.stringify(body)
    });
    const response = await worker.fetch(request, environment(options.env));
    return { response, payload: await response.json().catch(() => null), upstreamCalls };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('rejects requests from unapproved origins before calling the provider', async () => {
  const result = await invoke(validBody, new Response('{}'), { origin: 'https://attacker.example' });
  assert.equal(result.response.status, 403);
  assert.equal(result.upstreamCalls, 0);
});

test('answers CORS preflight without calling the provider', async () => {
  const result = await invoke(null, new Response('{}'), { method: 'OPTIONS' });
  assert.equal(result.response.status, 204);
  assert.equal(result.upstreamCalls, 0);
});

test('rejects non-POST methods', async () => {
  const result = await invoke(null, new Response('{}'), { method: 'GET' });
  assert.equal(result.response.status, 405);
  assert.equal(result.upstreamCalls, 0);
});

test('reports missing server-side API configuration safely', async () => {
  const result = await invoke(validBody, new Response('{}'), { env: { OPENROUTER_API_KEY: '' } });
  assert.equal(result.response.status, 503);
  assert.match(result.payload.error, /not configured/i);
});

test('rejects malformed conversation payloads before provider access', async () => {
  const result = await invoke({ system: '', messages: [] }, new Response('{}'));
  assert.equal(result.response.status, 400);
  assert.equal(result.upstreamCalls, 0);
});

test('returns text from a normal OpenRouter response', async () => {
  const result = await invoke(validBody, new Response(JSON.stringify({
    choices: [{ message: { content: 'Stay indoors during peak pollution.' } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  assert.equal(result.response.status, 200);
  assert.equal(result.payload.reply, 'Stay indoors during peak pollution.');
});

test('handles HTTP 200 responses containing a per-choice provider error', async () => {
  const result = await invoke(validBody, new Response(JSON.stringify({
    choices: [{ error: { code: 503, message: 'private upstream diagnostic' } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  assert.equal(result.response.status, 502);
  assert.match(result.payload.error, /temporarily unavailable/i);
  assert.doesNotMatch(JSON.stringify(result.payload), /private upstream diagnostic|test-only-secret/);
});

test('handles text-block arrays without returning empty content', async () => {
  const result = await invoke(validBody, new Response(JSON.stringify({
    choices: [{ message: { content: [{ type: 'text', text: 'Check the local AQI.' }] } }]
  }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  assert.equal(result.response.status, 200);
  assert.equal(result.payload.reply, 'Check the local AQI.');
});

test('does not expose provider error bodies for HTTP failures', async () => {
  const result = await invoke(validBody, new Response(JSON.stringify({
    error: { message: 'private provider diagnostic and secret test-only-secret' }
  }), { status: 401, headers: { 'Content-Type': 'application/json' } }));
  assert.equal(result.response.status, 502);
  assert.doesNotMatch(JSON.stringify(result.payload), /private provider diagnostic|test-only-secret/);
});

test('Durable Object rate limiter allows up to its limit and then blocks', async () => {
  const values = new Map();
  const storage = {
    transaction: async callback => callback({
      get: async key => values.get(key),
      put: async (key, value) => values.set(key, value)
    })
  };
  const limiter = new RateLimiter({ storage });
  const first = await limiter.fetch(new Request('https://limiter.test/check?limit=2&windowMs=60000'));
  const second = await limiter.fetch(new Request('https://limiter.test/check?limit=2&windowMs=60000'));
  const third = await limiter.fetch(new Request('https://limiter.test/check?limit=2&windowMs=60000'));
  assert.equal(first.status, 204);
  assert.equal(second.status, 204);
  assert.equal(third.status, 429);
});
