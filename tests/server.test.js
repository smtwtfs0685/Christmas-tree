import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createAppServer } from '../server.js';

let sandbox;
let server;
let port;

before(async () => {
  sandbox = await mkdtemp(join(tmpdir(), 'christmas-tree-test-'));
  const publicDirectory = join(sandbox, 'public');
  await mkdir(publicDirectory);
  await writeFile(join(publicDirectory, 'index.html'), '<h1>圣诞树</h1>');
  await writeFile(join(publicDirectory, 'example.wasm'), Buffer.from([0x00, 0x61, 0x73, 0x6d]));
  await writeFile(join(sandbox, 'outside.txt'), 'not public');
  await symlink(join(sandbox, 'outside.txt'), join(publicDirectory, 'link.txt'));
  server = createAppServer(publicDirectory);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = server.address().port;
});

after(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (sandbox) await rm(sandbox, { recursive: true, force: true });
});

function request(path, options = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({
      host: '127.0.0.1', port, path, agent: false, ...options
    }, response => {
      const chunks = [];
      response.on('data', data => chunks.push(data));
      response.on('error', reject);
      response.on('end', () => resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks)
      }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('serves the start page with a local-only content policy', async () => {
  const page = await request('/');
  assert.equal(page.statusCode, 200);
  assert.equal(page.body.toString(), '<h1>圣诞树</h1>');
  assert.match(page.headers['content-security-policy'], /connect-src 'self'/);
});

test('serves WASM with the expected media type', async () => {
  const model = await request('/example.wasm');
  assert.equal(model.statusCode, 200);
  assert.equal(model.headers['content-type'], 'application/wasm');
  assert.deepEqual(model.body, Buffer.from([0x00, 0x61, 0x73, 0x6d]));
  const head = await request('/example.wasm', { method: 'HEAD' });
  assert.equal(head.headers['content-length'], '4');
  assert.equal(head.body.length, 0);
});

test('limits access to public files and rejects unrelated hosts and methods', async () => {
  for (const path of ['/missing', '/%2e%2e/outside.txt', '/link.txt']) {
    assert.equal((await request(path)).statusCode, 404);
  }
  assert.equal((await request('/', { headers: { Host: 'not-local.example' } })).statusCode, 400);
  assert.equal((await request('/', { method: 'POST' })).statusCode, 405);
});
