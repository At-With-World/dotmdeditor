import type { ApiTokenRecord } from '../entities/api-token';

export interface ApiTokenRepository {
  listByUser(userId: string): Promise<ApiTokenRecord[]>;
  findByTokenHash(tokenHash: string): Promise<ApiTokenRecord | null>;
  create(record: ApiTokenRecord): Promise<void>;
  touchLastUsed(params: {
    readonly id: string;
    readonly lastUsedAt: string;
  }): Promise<void>;
  revokeForUser(params: {
    readonly id: string;
    readonly userId: string;
    readonly revokedAt: string;
  }): Promise<boolean>;
}
