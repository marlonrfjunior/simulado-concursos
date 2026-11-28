'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createServer } = require('../../../src/backend/server');
const { ensureCourseStore } = require('../../../src/backend/models/course-store');

async function startServer(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'simulado-security-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { coursesDir } = await ensureCourseStore(root);
  const server = await createServer(coursesDir);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve())));
  return `http://127.0.0.1:${server.address().port}`;
}

test('security: static server blocks encoded traversal and malformed paths', async (t) => {
  const baseUrl = await startServer(t);
  const blockedPaths = [
    '/%2e%2e%2fbackend/server.js',
    '/..%2f..%2fpackage.json',
    '/%252e%252e%252fbackend/server.js'
  ];

  for (const route of blockedPaths) {
    const response = await fetch(`${baseUrl}${route}`);
    assert.ok([403, 404].includes(response.status), `${route} should not be served`);
    assert.doesNotMatch(await response.text(), /module\.exports|"scripts"/);
  }
  const malformed = await fetch(`${baseUrl}/%E0%A4%A`);
  assert.equal(malformed.status, 400);
});

test('security: malformed JSON is rejected with a bounded JSON error and no stack trace', async (t) => {
  const baseUrl = await startServer(t);
  const response = await fetch(`${baseUrl}/api/courses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"bank":'
  });
  assert.equal(response.status, 400);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const body = await response.json();
  assert.match(body.error, /JSON|fim de entrada|esperado/i);
  assert.equal(Object.hasOwn(body, 'stack'), false);
});

test('security: request bodies over 20 MB receive HTTP 413 without dropping the connection', async (t) => {
  const baseUrl = await startServer(t);
  const oversized = Buffer.alloc(20 * 1024 * 1024 + 1);
  const response = await fetch(`${baseUrl}/api/courses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: oversized
  });
  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /limite de 20 MB/);
});
