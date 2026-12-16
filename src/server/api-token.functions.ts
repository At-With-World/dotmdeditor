import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type {
  ApiTokenSummary,
  CreatedApiToken,
} from '../domain/entities/api-token';
import { requireSession } from '../infrastructure/auth/session-provider';
import { createServerContainer } from './container';

const UNAUTHORIZED_MSG = 'Unauthorized: please sign in to manage API tokens.';

const apiTokenScopeSchema = z.enum(['docs:read', 'docs:write', 'shares:write']);
const apiTokenExpirySchema = z.enum(['never', '30d', '90d', '1y']);

const createApiTokenSchema = z.object({
  name: z.string().trim().min(1, 'Token name is required.').max(80),
  scopes: z.array(apiTokenScopeSchema).min(1, 'Select at least one scope.'),
  expiry: apiTokenExpirySchema.default('never'),
});

const revokeApiTokenSchema = z.object({
  tokenId: z.string().min(1).max(128),
});

export const listApiTokensFn = createServerFn({ method: 'GET' }).handler(
  async (): Promise<ApiTokenSummary[]> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { apiTokens } = createServerContainer();
    return await apiTokens.listTokens(currentUser.id);
  },
);

export const createApiTokenFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof createApiTokenSchema>) =>
    createApiTokenSchema.parse(input),
  )
  .handler(async ({ data }): Promise<CreatedApiToken> => {
    const currentUser = await requireSession(UNAUTHORIZED_MSG);
    const { apiTokens } = createServerContainer();
    return await apiTokens.createToken(currentUser.id, data);
  });

export const revokeApiTokenFn = createServerFn({ method: 'POST' })
  .validator((input: z.infer<typeof revokeApiTokenSchema>) =>
    revokeApiTokenSchema.parse(input),
  )
  .handler(
    async ({
      data,
    }): Promise<{ readonly success: true; readonly revokedAt: string }> => {
      const currentUser = await requireSession(UNAUTHORIZED_MSG);
      const { apiTokens } = createServerContainer();
      return await apiTokens.revokeToken(currentUser.id, data.tokenId);
    },
  );
