import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { RawData } from 'ws';
import { MAX_VOICE_SIGNAL_BYTES, validateClientMessage } from '@masoi/shared';
import type { ServerMessage } from '@masoi/shared';
import { handleHttp } from './http.js';
import { reject, RoomManager, TokenBucket } from './rooms.js';
import type { RoomOptions, RoomPeer } from './rooms.js';
import { RoomStore } from './store.js';

const MAX_PAYLOAD = 16 * 1024;
const MAX_BUFFERED_BYTES = 1024 * 1024;
const DEFAULT_CLIENT_DIST = fileURLToPath(new URL('../../client/dist', import.meta.url));

export interface ServerOptions extends RoomOptions {
  port?: number;
  host?: string;
  databasePath?: string;
  clientDist?: string;
}

export interface RunningServer {
  port: number;
  close(): Promise<void>;
}

function messageText(data: RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return (Buffer.isBuffer(data) ? data : Buffer.from(data)).toString('utf8');
}

export async function startServer(options: ServerOptions = {}): Promise<RunningServer> {
  const port = options.port ?? Number(process.env.PORT ?? 8787);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) throw new Error('PORT không hợp lệ.');
  const onError = options.onError ?? console.error;
  const directory = resolve(options.clientDist ?? DEFAULT_CLIENT_DIST);
  const store = new RoomStore(options.databasePath ?? resolve(dataDirectory(), 'masoi.db'));
  let rooms: RoomManager;
  try {
    rooms = new RoomManager(store, options);
  } catch (error) {
    store.close();
    throw error;
  }
  const http = createServer((request, response) => {
    void handleHttp(request, response, directory).catch((error: unknown) => {
      if (response.destroyed) return;
      onError(error);
      if (response.headersSent) response.destroy();
      else response.writeHead(500).end('Máy chủ gặp lỗi. Vui lòng thử lại.');
    });
  });
  const sockets = new WebSocketServer({ server: http, maxPayload: MAX_VOICE_SIGNAL_BYTES + 1024, perMessageDeflate: false });
  const awaitingPong = new Set<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const socket of sockets.clients) {
      if (socket.readyState !== WebSocket.OPEN) continue;
      if (awaitingPong.has(socket)) socket.terminate();
      else {
        awaitingPong.add(socket);
        socket.ping();
      }
    }
  }, 15_000);
  heartbeat.unref();

  sockets.on('connection', (socket) => {
    const limit = new TokenBucket(120, 30);
    const voiceLimit = new TokenBucket(360, 90);
    const peer: RoomPeer = {
      send(message: ServerMessage) {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (socket.bufferedAmount > MAX_BUFFERED_BYTES) socket.terminate();
        else socket.send(JSON.stringify(message));
      },
      replace() { socket.close(1000, 'Phiên đã được kết nối lại.'); },
    };
    let work = Promise.resolve();
    const run = (task: () => Promise<void>) => {
      work = work.then(task).catch((error: unknown) => {
        onError(error);
        reject(peer, 'SERVER_ERROR', 'Máy chủ gặp lỗi. Vui lòng thử lại.');
      });
    };
    socket.on('error', () => {
      // ws handles the close handshake for malformed frames and oversized messages.
    });
    socket.on('pong', () => awaitingPong.delete(socket));
    socket.on('close', () => {
      awaitingPong.delete(socket);
      run(() => rooms.disconnect(peer));
    });
    socket.on('message', (data, binary) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      let value: unknown;
      const payload = messageText(data);
      if (!binary) {
        try {
          value = JSON.parse(payload);
        } catch {
          // Handled by the shared message validator.
        }
      }
      const signal = !!value && typeof value === 'object' && 'type' in value && value.type === 'VOICE_SIGNAL';
      if (!(signal ? voiceLimit : limit).take(Date.now())) {
        reject(peer, 'RATE_LIMITED', 'Bạn đang gửi yêu cầu quá nhanh.');
        socket.close(1008, 'Bạn đang gửi yêu cầu quá nhanh.');
        return;
      }
      if (Buffer.byteLength(payload) > MAX_PAYLOAD && !signal) {
        socket.close(1009, 'Tin nhắn quá lớn.');
        return;
      }
      const result = validateClientMessage(value);
      if (result.kind === 'IGNORE') return;
      if (result.kind === 'INVALID') reject(peer, result.error, result.message);
      else run(() => rooms.receive(peer, result.message));
    });
  });

  let closing: Promise<void> | undefined;
  const close = (): Promise<void> => {
    closing ??= (async () => {
      clearInterval(heartbeat);
      const roomClose = rooms.close();
      for (const socket of sockets.clients) socket.terminate();
      const wsClose = new Promise<void>((done) => sockets.close(() => done()));
      const httpClose = new Promise<void>((done) => http.close(() => done()));
      await Promise.all([roomClose, wsClose, httpClose]);
    })();
    return closing;
  };
  try {
    await new Promise<void>((done, fail) => {
      http.once('error', fail);
      http.listen(port, options.host ?? '0.0.0.0', () => {
        http.off('error', fail);
        done();
      });
    });
  } catch (error) {
    await close();
    throw error;
  }
  http.on('error', onError);
  return { port: (http.address() as { port: number }).port, close };
}

function dataDirectory(): string {
  const configured = process.env.DATA_DIR;
  // Render's free service has no mount. Use its writable, ephemeral workspace.
  if (process.env.RENDER === 'true' && configured === '/var/data' && !existsSync(configured)) return '.data';
  return configured ?? '.data';
}
