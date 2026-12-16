import type { AuthenticatedApiActor } from '../../domain/entities/api-token';
import type { ApiTokenUseCases } from '../../application/api-tokens/api-token.use-cases';

/**
 * Extracts a Bearer token from the HTTP Authorization header (or X-API-Key fallback)
 * and verifies it against hashed Personal Access Tokens in D1.
 */
export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization')?.trim();
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  const apiKeyHeader = request.headers.get('X-API-Key')?.trim();
  if (apiKeyHeader) {
    return apiKeyHeader;
  }

  return null;
}

export async function authenticateApiRequest(
  request: Request,
  apiTokens: ApiTokenUseCases,
): Promise<AuthenticatedApiActor | null> {
  const rawToken = extractBearerToken(request);
  if (!rawToken) return null;
  return await apiTokens.authenticateToken(rawToken);
}
