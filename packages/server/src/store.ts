import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import type { GameEvent, GameState } from '@masoi/engine';
import { defaultSettings } from '@masoi/shared';
import type { GameSettings, PlayerId } from '@masoi/shared';

export interface RoomSeat {
  id: PlayerId;
  name: string;
  isBot: boolean;
  sessionHash: string | null;
  disconnectedAt: number | null;
}

export interface RoomMeta {
  hostId: PlayerId | null;
  hostAssignedAt: number;
  seats: RoomSeat[];
  settings: GameSettings;
  seed: string;
  gameNumber: number;
  botRandomCounter: number;
}

export interface RoomData {
  code: string;
  meta: RoomMeta;
  state: GameState | null;
  updatedAt: number;
}

interface RoomEvent { type: string; at: number }

export class RoomStore {
  private readonly db: Database.Database;
  private readonly write: (data: RoomData, events: GameEvent[], roomEvent?: RoomEvent) => void;

  constructor(path: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY,
        meta_json TEXT NOT NULL,
        state_json TEXT,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY,
        room_code TEXT NOT NULL,
        game_id TEXT,
        at INTEGER NOT NULL,
        event_json TEXT NOT NULL
      );
    `);

    const upsert = this.db.prepare(`
      INSERT INTO rooms (code, meta_json, state_json, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        meta_json = excluded.meta_json, state_json = excluded.state_json, updated_at = excluded.updated_at
    `);
    const append = this.db.prepare('INSERT INTO events (room_code, game_id, at, event_json) VALUES (?, ?, ?, ?)');
    this.write = this.db.transaction((data: RoomData, events: GameEvent[], roomEvent?: RoomEvent) => {
      const { code, meta, state, updatedAt } = data;
      upsert.run(code, JSON.stringify(meta), state === null ? null : JSON.stringify(state), updatedAt);
      if (roomEvent) append.run(code, state?.gameId ?? null, roomEvent.at, JSON.stringify(roomEvent));
      for (const event of events) {
        append.run(code, state!.gameId, event.entry.at, JSON.stringify(event));
      }
    });
  }

  load(since: number): RoomData[] {
    this.db.prepare('DELETE FROM rooms WHERE updated_at <= ?').run(since);
    const rows = this.db.prepare('SELECT code, meta_json, state_json, updated_at FROM rooms').all() as {
      code: string; meta_json: string; state_json: string | null; updated_at: number;
    }[];
    return rows.map((row) => {
      const meta = JSON.parse(row.meta_json) as RoomMeta;
      const state = row.state_json === null ? null : JSON.parse(row.state_json) as GameState;
      meta.settings = restoreSettings(meta.settings);
      if (state) state.settings = restoreSettings(state.settings);
      return { code: row.code, meta, state, updatedAt: row.updated_at };
    });
  }

  save(data: RoomData, events: GameEvent[] = [], roomEvent?: RoomEvent): void {
    this.write(data, events, roomEvent);
  }

  remove(code: string): void {
    this.db.prepare('DELETE FROM rooms WHERE code = ?').run(code);
  }

  close(): void {
    this.db.close();
  }
}

function restoreSettings(settings: GameSettings): GameSettings {
  if (settings.playMode !== undefined) return { ...settings, voiceEnabled: settings.voiceEnabled ?? true };
  // Earlier rooms were already using concurrent night actions and Noise.
  return { ...defaultSettings(settings.ruleMode), ...settings, playMode: 'IN_PERSON' };
}
