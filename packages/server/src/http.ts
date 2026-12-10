import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

async function fileSize(path: string): Promise<number | undefined> {
  try {
    const info = await stat(path);
    return info.isFile() ? info.size : undefined;
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw error;
  }
}

function end(response: ServerResponse, status: number, message: string): void {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(message);
}

function within(directory: string, file: string): boolean {
  const path = relative(directory, file);
  return path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path);
}

export async function handleHttp(request: IncomingMessage, response: ServerResponse, directory: string): Promise<void> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    return end(response, 405, 'Phương thức không được hỗ trợ.');
  }

  let path: string;
  try {
    path = decodeURIComponent((request.url ?? '/').split('?', 1)[0]!);
  } catch {
    return end(response, 400, 'Đường dẫn không hợp lệ.');
  }
  if (!path.startsWith('/') || path.includes('\0') || path.includes('\\')) {
    return end(response, 400, 'Đường dẫn không hợp lệ.');
  }
  if (path === '/health') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(request.method === 'HEAD' ? undefined : '{"ok":true}');
    return;
  }

  let file = resolve(directory, '.' + path);
  if (!within(directory, file)) return end(response, 404, 'Không tìm thấy trang.');
  let size = await fileSize(file);
  if (size === undefined) {
    file = resolve(directory, 'index.html');
    size = await fileSize(file);
  }
  if (size === undefined) return end(response, 404, 'Không tìm thấy trang.');
  const [canonicalDirectory, canonicalFile] = await Promise.all([realpath(directory), realpath(file)]);
  if (!within(canonicalDirectory, canonicalFile)) return end(response, 404, 'Không tìm thấy trang.');
  response.writeHead(200, {
    'Content-Type': contentTypes[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': size,
    'X-Content-Type-Options': 'nosniff',
  });
  if (request.method === 'HEAD') response.end();
  else await pipeline(createReadStream(canonicalFile), response);
}
