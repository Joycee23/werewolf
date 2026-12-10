import { ROLE_CATALOGUE } from '@masoi/shared';
import type { PlayerId } from '@masoi/shared';
import { randomInt, shuffle } from './rng.js';
import { reject } from './reject.js';
import type { GameState, NoiseTask, PlayerState } from './state.js';
import { record } from './state.js';

export function buildNoise(state: GameState, player: PlayerState): NoiseTask {
  // D-29: Noise follows the effective role, even if the player has multiple abilities.
  const level = ROLE_CATALOGUE[player.effectiveRole].noiseLevel;
  if (level === 'EFFECTIVE') throw new Error('Noise requires a concrete effective role');
  const operator = randomInt(state.rng, 2) === 0 ? '+' : '-';
  const left = randomInt(state.rng, level + 1);
  const right = randomInt(state.rng, (operator === '+' ? level - left : left) + 1);
  const answer = operator === '+' ? left + right : left - right;
  const distractors = Array.from({ length: level + 1 }, (_, index) => index).filter((choice) => choice !== answer);
  const choices = shuffle([answer, ...shuffle(distractors, state.rng).slice(0, level === 30 ? 3 : 2)], state.rng);
  return { playerId: player.id, left, operator, right, answer, choices, completed: false };
}

export function answerNoise(state: GameState, playerId: PlayerId, answer: number): void {
  const task = state.night?.noise.find((task) => task.playerId === playerId);
  if (!task || task.completed) reject('ALREADY_COMPLETED', 'Bài tính của bạn đã hoàn tất.');
  if (!task.choices.includes(answer)) reject('INVALID_COMMAND', 'Hãy chọn một đáp án có sẵn.');
  task.completed = answer === task.answer;
  if (!task.completed) task.retries = (task.retries ?? 0) + 1;
  record(state, { kind: 'PLAYER_PRIVATE', playerIds: [playerId] },
    task.completed ? 'NOISE_COMPLETED' : 'NOISE_RETRY');
}
