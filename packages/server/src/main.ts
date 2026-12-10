import { startServer } from './index.js';

const configuredDelay = process.env.BOT_DELAY_MS;
const botDelayMs = configuredDelay === undefined ? undefined : Number(configuredDelay);
if (botDelayMs !== undefined && (!Number.isInteger(botDelayMs) || botDelayMs < 0 || botDelayMs > 2 ** 31 - 1)) {
  throw new Error('BOT_DELAY_MS không hợp lệ.');
}

const server = await startServer({ botDelayMs });
console.log('Máy chủ Ma Sói đang lắng nghe tại cổng ' + server.port + '.');
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void server.close().catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    });
  });
}
