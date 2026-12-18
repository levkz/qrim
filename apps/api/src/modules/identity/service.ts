import { createHash, randomBytes } from 'node:crypto';
import {
  type CreatePatInput,
  type CreatePatResponse,
  type PatScope,
  type PersonalAccessToken,
  createId,
} from '@qrim/shared';
import type { Database } from '../../db/client';
import { writeOutboxEvent } from '../../db/outbox';
import { ForbiddenError, NotFoundError } from '../../lib/errors';
import type { PatRepository } from './repository';
import type { PatRow } from './schema';

export const PAT_TOKEN_PREFIX = 'qrim_pat_';

export type VerifiedPat = {
  user: {
    id: string;
    email: string;
    name: string;
  };
  tokenId: string;
  scopes: PatScope[];
};

export interface IdentityService {
  createPat(userId: string, input: CreatePatInput): Promise<CreatePatResponse>;
  listPats(userId: string): Promise<PersonalAccessToken[]>;
  revokePat(userId: string, patId: string): Promise<PersonalAccessToken>;
  verifyPat(plaintextToken: string): Promise<VerifiedPat | null>;
}

export interface CreateIdentityServiceDeps {
  db: Database;
  repo: PatRepository;
  now?: () => Date;
}

function hashToken(plaintextToken: string): string {
  return createHash('sha256').update(plaintextToken).digest('hex');
}

function generatePlaintextPat(): { plaintextToken: string; prefix: string; tokenHash: string } {
  const secret = randomBytes(32).toString('base64url');
  const plaintextToken = `${PAT_TOKEN_PREFIX}${secret}`;
  const prefix = plaintextToken.slice(0, 16);
  const tokenHash = hashToken(plaintextToken);
  return { plaintextToken, prefix, tokenHash };
}

function toDto(row: PatRow): PersonalAccessToken {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: row.scopes,
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Creates the IdentityService managing scoped Personal Access Tokens (PATs).
 */
export function createIdentityService(deps: CreateIdentityServiceDeps): IdentityService {
  const now = deps.now ?? (() => new Date());

  return {
    async createPat(userId, input) {
      const id = createId();
      const createdAt = now();
      const { plaintextToken, prefix, tokenHash } = generatePlaintextPat();
      const uniqueScopes = Array.from(new Set(input.scopes));
      const expiresAt =
        input.expiresInDays !== undefined
          ? new Date(createdAt.getTime() + input.expiresInDays * 86_400_000)
          : null;

      const created = await deps.db.transaction(async (tx) => {
        const row = await deps.repo.create(tx, {
          id,
          userId,
          name: input.name,
          prefix,
          tokenHash,
          scopes: uniqueScopes,
          expiresAt,
          createdAt,
        });

        await writeOutboxEvent(tx, {
          eventType: 'identity.pat_created',
          aggregateId: row.id,
          payload: {
            tokenId: row.id,
            userId,
            scopes: uniqueScopes,
          },
        });

        return row;
      });

      return {
        token: toDto(created),
        plaintextToken,
      };
    },

    async listPats(userId) {
      const rows = await deps.repo.listByUserId(deps.db, userId);
      return rows.map(toDto);
    },

    async revokePat(userId, patId) {
      const existing = await deps.repo.findById(deps.db, patId);
      if (!existing) {
        throw new NotFoundError('PersonalAccessToken', patId);
      }
      if (existing.userId !== userId) {
        throw new ForbiddenError('You do not have permission to revoke this token');
      }
      if (existing.revokedAt) {
        return toDto(existing);
      }

      const revokedAt = now();
      const updated = await deps.db.transaction(async (tx) => {
        const row = await deps.repo.revoke(tx, patId, revokedAt);
        if (!row) {
          throw new NotFoundError('PersonalAccessToken', patId);
        }

        await writeOutboxEvent(tx, {
          eventType: 'identity.pat_revoked',
          aggregateId: row.id,
          payload: {
            tokenId: row.id,
            userId,
          },
        });

        return row;
      });

      return toDto(updated);
    },

    async verifyPat(plaintextToken) {
      if (!plaintextToken.startsWith(PAT_TOKEN_PREFIX)) {
        return null;
      }

      const tokenHash = hashToken(plaintextToken);
      const match = await deps.repo.findByHashWithUser(deps.db, tokenHash);
      if (!match) {
        return null;
      }

      const currentTime = now();
      if (match.pat.revokedAt !== null) {
        return null;
      }
      if (match.pat.expiresAt !== null && match.pat.expiresAt.getTime() <= currentTime.getTime()) {
        return null;
      }

      // Throttle lastUsedAt updates to at most once per minute to avoid write amplification on hot loops.
      if (
        !match.pat.lastUsedAt ||
        currentTime.getTime() - match.pat.lastUsedAt.getTime() >= 60_000
      ) {
        await deps.repo.touchLastUsed(deps.db, match.pat.id, currentTime);
      }

      return {
        user: match.user,
        tokenId: match.pat.id,
        scopes: match.pat.scopes,
      };
    },
  };
}
