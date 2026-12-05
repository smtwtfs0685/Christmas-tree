import { createReadStream, existsSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer as httpServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const publicDirectory = fileURLToPath(new URL('./public/', import.meta.url));
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm'
};
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff'
};

export function createAppServer(directory = publicDirectory) {
  const root = resolve(directory);

  return httpServer(async (req, res) => {
    const port = req.socket.localPort;
    const host = req.headers.host?.toLowerCase();
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.writeHead(400).end();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }

    let path;
    try {
      path = decodeURIComponent(req.url.split('?', 1)[0]);
    } catch {
      res.writeHead(400).end();
      return;
    }
    const parts = path.split('/').filter(Boolean);
    if (!path.startsWith('/') || path.startsWith('//') || /[\\\0]/.test(path)
        || parts.some(part => part.startsWith('.'))) {
      res.writeHead(404).end();
      return;
    }

    try {
      const [actualRoot, file] = await Promise.all([
        realpath(root),
        realpath(resolve(root, ...parts.length ? parts : ['index.html']))
      ]);
      const info = await stat(file);
      if (!file.startsWith(actualRoot + sep) || !info.isFile()) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        ...securityHeaders,
        'Content-Type': mimeTypes[extname(file)] ?? 'application/octet-stream',
        'Content-Length': info.size
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = createReadStream(file);
      stream.on('error', () => res.destroy());
      res.on('close', () => stream.destroy());
      stream.pipe(res);
    } catch (error) {
      if (res.headersSent) {
        res.destroy();
      } else {
        res.writeHead(['ENOENT', 'ENOTDIR', 'EACCES'].includes(error.code) ? 404 : 500).end();
      }
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 5173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('PORT 必须是 1–65535 范围内的整数。');
    process.exit(1);
  }
  if (!existsSync(resolve(publicDirectory, 'hand', 'vision_bundle.mjs'))) {
    console.log('提示：如需手势识别和自动圣诞帽，请先运行 node scripts/prepare-assets.js。');
  }
  const server = createAppServer();
  server.on('error', error => {
    const detail = error.code === 'EADDRINUSE'
      ? `端口 ${port} 已被占用。可以试试 PORT=5174 node server.js。`
      : error.message;
    console.error(`无法启动圣诞树：${detail}`);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`圣诞树已启动：http://127.0.0.1:${port}/`);
  });
}
