import type { RoleDefinition } from './registry.js';

export const idiot: RoleDefinition = {
  implemented: true,
  // D-25: the vote manager keeps required ballots pending after the deadline.
  vote: { canAbstain: () => false },
};
