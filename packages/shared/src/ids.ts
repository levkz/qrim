import { uuidv7 } from 'uuidv7';

/** Generate a time-ordered UUIDv7 identifier. */
export function createId(): string {
  return uuidv7();
}
