import type { RejectCode } from '@masoi/shared';

export class RuleRejection extends Error {
  constructor(readonly code: RejectCode, message: string) {
    super(message);
  }
}

export function reject(code: RejectCode, message: string): never {
  throw new RuleRejection(code, message);
}
