// Cursor pagination (contract 8.4): `limit` defaults to 25, capped at 100.
// The cursor is opaque to clients: here it is the base64url of the last id
// served, over a list sorted by a stable key.

import { ApiError, ErrorCode } from './errors';

export interface Page<T> {
  items: T[];
  next_cursor?: string;
}

export function parseLimit(raw: unknown): number {
  if (raw === undefined || raw === '') return 25;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    throw new ApiError(ErrorCode.VALIDATION_FAILED, 'limit must be an integer from 1 to 100', {
      fields: { limit: ['range'] },
    });
  }
  return n;
}

const encode = (id: string) => Buffer.from(id, 'utf8').toString('base64url');
const decode = (cursor: string) => Buffer.from(cursor, 'base64url').toString('utf8');

/** `sorted` must already be in the order the client expects. */
export function paginate<T extends { id: string }>(sorted: T[], rawLimit: unknown, cursor?: string): Page<T> {
  const limit = parseLimit(rawLimit);
  let start = 0;
  if (cursor) {
    const index = sorted.findIndex((x) => x.id === decode(cursor));
    if (index < 0) {
      throw new ApiError(ErrorCode.VALIDATION_FAILED, 'Unknown cursor', { fields: { cursor: ['unknown'] } });
    }
    start = index + 1;
  }
  const items = sorted.slice(start, start + limit);
  const hasMore = start + limit < sorted.length;
  return hasMore ? { items, next_cursor: encode(items[items.length - 1].id) } : { items };
}
