import { randomInt } from '../rng.js';
import type { RoleDefinition } from './registry.js';

export const drunk: RoleDefinition = {
  implemented: true,
  // D-16: once picked, all hooks run for the effective role.
  hideBaseRoleFromSelf: true,
  pickEffectiveRole: (state) => state.settings.drunkPool[randomInt(state.rng, state.settings.drunkPool.length)]!,
};
