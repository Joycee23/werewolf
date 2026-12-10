import { MAX_ROOM_PLAYERS } from './protocol.js';
import type { ServerMessage } from './protocol.js';

const channels = ['LOBBY', 'DAY', 'WOLF', 'END'] as const;
export type VoiceChannel = typeof channels[number];
export const MAX_VOICE_SIGNAL_BYTES = 64 * 1024;

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export type VoiceSignal =
  | { description: { type: 'offer' | 'answer'; sdp: string } }
  | { candidate: { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null } };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function fields(value: unknown, keys: string[]): value is Record<string, unknown> {
  return record(value) && Object.keys(value).every((key) => keys.includes(key));
}

function optionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function nullableString(value: unknown): boolean {
  return value === null || optionalString(value);
}

const encoder = new TextEncoder();

export function isVoiceSignal(value: unknown): value is VoiceSignal {
  if (!record(value) || Object.keys(value).length !== 1) return false;
  const { description, candidate } = value;
  const valid = (fields(description, ['type', 'sdp'])
    && (description.type === 'offer' || description.type === 'answer') && typeof description.sdp === 'string'
    && description.sdp.length > 0 && description.sdp.length <= MAX_VOICE_SIGNAL_BYTES)
    || (fields(candidate, ['candidate', 'sdpMid', 'sdpMLineIndex', 'usernameFragment'])
      && typeof candidate.candidate === 'string' && candidate.candidate.length <= MAX_VOICE_SIGNAL_BYTES
      && nullableString(candidate.sdpMid) && nullableString(candidate.usernameFragment)
      && (candidate.sdpMLineIndex == null || (typeof candidate.sdpMLineIndex === 'number'
        && Number.isInteger(candidate.sdpMLineIndex) && candidate.sdpMLineIndex >= 0 && candidate.sdpMLineIndex <= 65535)));
  return valid && encoder.encode(JSON.stringify(value)).length <= MAX_VOICE_SIGNAL_BYTES;
}

function isIceUrl(value: unknown): boolean {
  return typeof value === 'string' && /^(stun|stuns|turn|turns):[^\s]+$/i.test(value);
}

export function isIceServers(value: unknown): value is IceServer[] {
  return Array.isArray(value) && value.every((server) => fields(server, ['urls', 'username', 'credential'])
    && (isIceUrl(server.urls) || (Array.isArray(server.urls) && server.urls.length > 0 && server.urls.every(isIceUrl)))
    && optionalString(server.username) && optionalString(server.credential));
}

function playerId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256;
}

export type VoiceServerMessage = Extract<ServerMessage, { type: 'VOICE_CHANNEL' | 'VOICE_SIGNAL' | 'VOICE_PEER_STATE' }>;

export function isVoiceServerMessage(value: unknown): value is VoiceServerMessage {
  if (!record(value)) return false;
  switch (value.type) {
    case 'VOICE_CHANNEL':
      return (value.channel === null || channels.some((channel) => channel === value.channel))
        && Array.isArray(value.peers) && value.peers.length < MAX_ROOM_PLAYERS && value.peers.every(playerId)
        && new Set(value.peers).size === value.peers.length && (value.channel !== null || value.peers.length === 0)
        && isIceServers(value.iceServers);
    case 'VOICE_SIGNAL': return playerId(value.from) && isVoiceSignal(value.data);
    case 'VOICE_PEER_STATE':
      return playerId(value.playerId) && typeof value.speaking === 'boolean' && typeof value.muted === 'boolean';
    default: return false;
  }
}
