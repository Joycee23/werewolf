import { spawn } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import electron from 'electron';

const url = 'http://localhost:5173';
const deadline = Date.now() + 30_000;
let ready = false;
while (Date.now() < deadline) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1000) });
    if (response.ok) {
      ready = true;
      break;
    }
  } catch {
    // Vite is still starting.
  }
  await setTimeout(250);
}
if (!ready) throw new Error('Máy chủ phát triển chưa sẵn sàng.');

const desktop = spawn(electron, ['.'], { stdio: 'inherit', env: { ...process.env, MASOI_DESKTOP_DEV_URL: url } });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => desktop.kill(signal));
desktop.on('exit', (code) => { process.exitCode = code ?? 0; });
