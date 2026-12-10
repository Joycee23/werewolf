import { isVoiceServerMessage } from '@masoi/shared';
import type { ClientMessage, ServerMessage } from '@masoi/shared';

export type Status = 'OFFLINE' | 'CONNECTING' | 'ONLINE' | 'RECONNECTING' | 'COLD';
type Session = Pick<Extract<ServerMessage, { type: 'SESSION' }>, 'code' | 'playerId' | 'sessionToken'>;

function read(key: string): string | null {
  try { return localStorage.getItem('masoi:' + key); }
  catch { return null; }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem('masoi:' + key);
    else localStorage.setItem('masoi:' + key, value);
  } catch {
    // The current connection remains usable when local storage is unavailable.
  }
}

export const preferences = {
  get name() { return read('name') ?? ''; },
  set name(value: string) { write('name', value); },
  get address() { return read('address'); },
  set address(value: string | null) { write('address', value); },
  get narration() { return read('narration') === 'on'; },
  set narration(value: boolean) { write('narration', value ? 'on' : 'off'); },
};

export class Connection {
  private socket?: WebSocket;
  private url = '';
  private retryTimer?: number;
  private slowTimer?: number;
  private attemptTimer?: number;
  private attempts = 0;
  private opened = false;
  private cold = false;
  private entry?: Extract<ClientMessage, { type: 'JOIN_ROOM' | 'CREATE_ROOM' }>;
  private token?: string;
  private room?: string;
  private entering = false;

  constructor(private onStatus: (status: Status) => void, private onMessage: (message: ServerMessage) => void) {}

  configure(url: string): void {
    if (url === this.url) return;
    clearTimeout(this.retryTimer);
    clearTimeout(this.attemptTimer);
    clearTimeout(this.slowTimer);
    const previous = this.socket;
    this.socket = undefined;
    previous?.close();
    this.url = url;
    this.attempts = 0;
    this.opened = false;
    this.cold = false;
    this.entry = undefined;
    this.entering = false;
    this.room = read(this.lastKey) ?? undefined;
    this.token = this.room ? read(this.roomKey(this.room)) ?? undefined : undefined;
    if (url) {
      this.slowTimer = window.setTimeout(() => {
        this.cold = true;
        this.onStatus('COLD');
      }, 4500);
      this.connect();
    } else {
      this.onStatus('OFFLINE');
    }
  }

  enter(message: Extract<ClientMessage, { type: 'JOIN_ROOM' | 'CREATE_ROOM' }>): void {
    if (this.entering) return;
    this.entry = message;
    if (!this.socket && this.url) this.connect();
    this.openEntry();
  }

  send(message: ClientMessage): boolean {
    if (this.socket?.readyState !== WebSocket.OPEN || this.entering) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  private get lastKey(): string { return this.url + ':last'; }
  private roomKey(code: string): string { return this.url + ':room:' + code; }

  private openEntry(): void {
    if (this.entering || !this.entry || this.socket?.readyState !== WebSocket.OPEN) return;
    const { entry } = this;
    this.room = entry.type === 'JOIN_ROOM' ? entry.code : undefined;
    this.token = this.room ? read(this.roomKey(this.room)) ?? undefined : undefined;
    this.entry = undefined;
    this.entering = true;
    this.socket.send(JSON.stringify(this.token ? { type: 'RECONNECT', sessionToken: this.token } : entry));
  }

  private clearSession(): void {
    if (this.room) write(this.roomKey(this.room), null);
    if (read(this.lastKey) === this.room) write(this.lastKey, null);
    this.token = undefined;
    this.room = undefined;
  }

  private saveSession(message: Session): void {
    this.token = message.sessionToken;
    this.room = message.code;
    write(this.roomKey(message.code), message.sessionToken);
    write(this.lastKey, message.code);
  }

  private connect(): void {
    this.onStatus(this.cold ? 'COLD' : this.attempts > 0 || this.opened ? 'RECONNECTING' : 'CONNECTING');
    const socket = new WebSocket(this.url);
    this.socket = socket;
    this.attemptTimer = window.setTimeout(() => socket.close(), 10_000);
    socket.addEventListener('open', () => {
      if (this.socket !== socket) return;
      clearTimeout(this.attemptTimer);
      clearTimeout(this.slowTimer);
      this.opened = true;
      this.cold = false;
      this.attempts = 0;
      if (this.entry) this.openEntry();
      else if (this.token) {
        this.entering = true;
        socket.send(JSON.stringify({ type: 'RECONNECT', sessionToken: this.token }));
      } else {
        this.onStatus('ONLINE');
      }
    });
    socket.addEventListener('message', ({ data }: MessageEvent<string>) => {
      if (this.socket !== socket) return;
      let message: ServerMessage;
      try { message = JSON.parse(data) as ServerMessage; }
      catch { return; }
      if (!message || typeof message !== 'object') return;
      if ((message.type === 'VOICE_CHANNEL' || message.type === 'VOICE_SIGNAL' || message.type === 'VOICE_PEER_STATE')
        && !isVoiceServerMessage(message)) return;
      if (message.type === 'SESSION') {
        this.saveSession(message);
        this.entering = false;
        this.onStatus('ONLINE');
      }
      if (message.type === 'ROOM_LEFT' || (message.type === 'REJECTED' && message.error === 'SESSION_INVALID')) {
        this.clearSession();
      }
      if (message.type === 'REJECTED' || message.type === 'ROOM_LEFT') {
        this.entering = false;
        this.onStatus('ONLINE');
      }
      this.onMessage(message);
    });
    socket.addEventListener('close', ({ code, reason }) => {
      if (this.socket !== socket) return;
      clearTimeout(this.attemptTimer);
      this.entering = false;
      // Another device now owns the seat. Avoid tabs repeatedly replacing one another.
      if (code === 1000 && reason === 'Phiên đã được kết nối lại.') {
        this.socket = undefined;
        this.token = undefined;
        this.onStatus('OFFLINE');
        this.onMessage({ type: 'REJECTED', error: 'SESSION_INVALID', message: 'Ghế này đã được mở ở một cửa sổ khác.' });
        return;
      }
      this.attempts++;
      this.onStatus(this.cold ? 'COLD' : 'RECONNECTING');
      this.retryTimer = window.setTimeout(() => this.connect(), Math.min(15_000, 500 * 2 ** (this.attempts - 1)));
    });
  }
}
