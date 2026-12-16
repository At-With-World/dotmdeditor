export type ApiTokenScope = 'docs:read' | 'docs:write' | 'shares:write';

export const ALL_API_TOKEN_SCOPES: readonly ApiTokenScope[] = [
  'docs:read',
  'docs:write',
  'shares:write',
] as const;

export const DEFAULT_API_TOKEN_SCOPES: readonly ApiTokenScope[] = [
  'docs:read',
  'docs:write',
] as const;

export type ApiTokenExpiryOption = 'never' | '30d' | '90d' | '1y';

export const API_TOKEN_PREFIX = 'dmd_';
export const MAX_ACTIVE_API_TOKENS_PER_USER = 20;

export interface ApiTokenRecord {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly tokenHash: string;
  readonly scopes: readonly ApiTokenScope[];
  readonly expiresAt: string | null;
  readonly lastUsedAt: string | null;
  readonly revokedAt: string | null;
  readonly createdAt: string;
}

export interface ApiTokenSummary {
  readonly id: string;
  readonly name: string;
  readonly tokenPrefix: string;
  readonly scopes: readonly ApiTokenScope[];
  readonly expiresAt: string | null;
  readonly lastUsedAt: string | null;
  readonly revokedAt: string | null;
  readonly createdAt: string;
}

export interface CreatedApiToken {
  readonly token: ApiTokenSummary;
  readonly plaintextToken: string;
}

export interface AuthenticatedApiActor {
  readonly userId: string;
  readonly tokenId: string;
  readonly scopes: readonly ApiTokenScope[];
}

export function normalizeApiTokenName(rawName: string): string {
  const trimmed = rawName.trim().slice(0, 80);
  return trimmed.length > 0 ? trimmed : 'MCP Agent Token';
}

export function normalizeApiTokenScopes(
  scopes: readonly ApiTokenScope[],
): ApiTokenScope[] {
  const allowed = new Set<ApiTokenScope>(ALL_API_TOKEN_SCOPES);
  const unique: ApiTokenScope[] = [];
  for (const scope of scopes) {
    if (allowed.has(scope) && !unique.includes(scope)) {
      unique.push(scope);
    }
  }
  return unique.length > 0 ? unique : ['docs:read'];
}

export function computeApiTokenExpiryIso(
  option: ApiTokenExpiryOption,
  nowMs: number,
): string | null {
  switch (option) {
    case '30d':
      return new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();
    case '90d':
      return new Date(nowMs + 90 * 24 * 60 * 60 * 1000).toISOString();
    case '1y':
      return new Date(nowMs + 365 * 24 * 60 * 60 * 1000).toISOString();
    case 'never':
      return null;
  }
}

export function isApiTokenExpired(
  expiresAt: string | null,
  nowMs: number,
): boolean {
  if (!expiresAt) return false;
  const parsed = Date.parse(expiresAt);
  if (Number.isNaN(parsed)) return true;
  return parsed <= nowMs;
}

export function hasApiTokenScope(
  scopes: readonly ApiTokenScope[],
  required: ApiTokenScope,
): boolean {
  return scopes.includes(required);
}

export function formatApiTokenPrefix(plaintextToken: string): string {
  return plaintextToken.slice(0, 12);
}

export function toApiTokenSummary(record: ApiTokenRecord): ApiTokenSummary {
  return {
    id: record.id,
    name: record.name,
    tokenPrefix: record.tokenPrefix,
    scopes: record.scopes,
    expiresAt: record.expiresAt,
    lastUsedAt: record.lastUsedAt,
    revokedAt: record.revokedAt,
    createdAt: record.createdAt,
  };
}
