import {
  API_TOKEN_PREFIX,
  computeApiTokenExpiryIso,
  formatApiTokenPrefix,
  isApiTokenExpired,
  MAX_ACTIVE_API_TOKENS_PER_USER,
  normalizeApiTokenName,
  normalizeApiTokenScopes,
  toApiTokenSummary,
  type ApiTokenExpiryOption,
  type ApiTokenRecord,
  type ApiTokenScope,
  type ApiTokenSummary,
  type AuthenticatedApiActor,
  type CreatedApiToken,
} from '../../domain/entities/api-token.ts';
import type { ApiTokenRepository } from '../../domain/repositories/api-token-repository';
import type {
  Clock,
  IdGenerator,
  SecretHasher,
  TokenGenerator,
} from '../../domain/repositories/ports';

export const API_TOKEN_LAST_USED_THROTTLE_MS = 15 * 60 * 1000; // 15 minutes

export interface ApiTokenUseCaseDeps {
  readonly apiTokenRepo: ApiTokenRepository;
  readonly tokenGenerator: TokenGenerator;
  readonly secretHasher: SecretHasher;
  readonly idGenerator: IdGenerator;
  readonly clock: Clock;
}

export function createApiTokenUseCases(deps: ApiTokenUseCaseDeps) {
  const { apiTokenRepo, tokenGenerator, secretHasher, idGenerator, clock } = deps;

  return {
    async listTokens(userId: string): Promise<ApiTokenSummary[]> {
      const records = await apiTokenRepo.listByUser(userId);
      return records.map(toApiTokenSummary);
    },

    async createToken(
      userId: string,
      input: {
        readonly name: string;
        readonly scopes: readonly ApiTokenScope[];
        readonly expiry: ApiTokenExpiryOption;
      },
    ): Promise<CreatedApiToken> {
      const existing = await apiTokenRepo.listByUser(userId);
      const nowMs = clock.nowMs();
      const activeCount = existing.filter(
        (t) => t.revokedAt === null && !isApiTokenExpired(t.expiresAt, nowMs),
      ).length;

      if (activeCount >= MAX_ACTIVE_API_TOKENS_PER_USER) {
        throw new Error(
          `Maximum of ${MAX_ACTIVE_API_TOKENS_PER_USER} active API tokens reached. Please revoke an unused token first.`,
        );
      }

      const plaintextToken = tokenGenerator.generateApiToken();
      const tokenHash = await secretHasher.sha256Hex(plaintextToken);
      const nowIso = clock.nowIso();

      const record: ApiTokenRecord = {
        id: idGenerator.nextId(),
        userId,
        name: normalizeApiTokenName(input.name),
        tokenPrefix: formatApiTokenPrefix(plaintextToken),
        tokenHash,
        scopes: normalizeApiTokenScopes(input.scopes),
        expiresAt: computeApiTokenExpiryIso(input.expiry, nowMs),
        lastUsedAt: null,
        revokedAt: null,
        createdAt: nowIso,
      };

      await apiTokenRepo.create(record);

      return {
        token: toApiTokenSummary(record),
        plaintextToken,
      };
    },

    async revokeToken(
      userId: string,
      tokenId: string,
    ): Promise<{ readonly success: true; readonly revokedAt: string }> {
      const revokedAt = clock.nowIso();
      const updated = await apiTokenRepo.revokeForUser({
        id: tokenId,
        userId,
        revokedAt,
      });

      if (!updated) {
        throw new Error('API token not found or already revoked.');
      }

      return { success: true, revokedAt };
    },

    async authenticateToken(
      rawToken: string,
    ): Promise<AuthenticatedApiActor | null> {
      const trimmed = rawToken.trim();
      if (!trimmed.startsWith(API_TOKEN_PREFIX) || trimmed.length < 24) {
        return null;
      }

      const tokenHash = await secretHasher.sha256Hex(trimmed);
      const record = await apiTokenRepo.findByTokenHash(tokenHash);
      if (!record) return null;

      const nowMs = clock.nowMs();
      if (record.revokedAt !== null) return null;
      if (isApiTokenExpired(record.expiresAt, nowMs)) return null;

      // Throttle lastUsedAt writes to at most once every 15 minutes to preserve D1 Free tier write quota
      const lastUsedMs = record.lastUsedAt ? Date.parse(record.lastUsedAt) : NaN;
      const shouldTouchLastUsed =
        Number.isNaN(lastUsedMs) ||
        nowMs - lastUsedMs >= API_TOKEN_LAST_USED_THROTTLE_MS;

      if (shouldTouchLastUsed) {
        try {
          await apiTokenRepo.touchLastUsed({
            id: record.id,
            lastUsedAt: clock.nowIso(),
          });
        } catch {
          // Ignore non-critical telemetry update error
        }
      }

      return {
        userId: record.userId,
        tokenId: record.id,
        scopes: record.scopes,
      };
    },
  };
}

export type ApiTokenUseCases = ReturnType<typeof createApiTokenUseCases>;
