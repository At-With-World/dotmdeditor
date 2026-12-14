import { getRequestHeaders } from '@tanstack/react-start/server';
import type { UserSession } from '../../domain/entities/user';
import { createAuth } from './better-auth';

export async function getOptionalSession(): Promise<UserSession | null> {
  try {
    const auth = createAuth();
    const headers = getRequestHeaders();
    const result = await auth.api.getSession({ headers });

    if (!result?.user) {
      return null;
    }

    return {
      id: result.user.id,
      email: result.user.email,
      name: result.user.name,
      createdAt:
        result.user.createdAt instanceof Date
          ? result.user.createdAt.toISOString()
          : String(result.user.createdAt),
    };
  } catch {
    return null;
  }
}

export async function requireSession(
  unauthorizedMessage = 'Unauthorized: please sign in to continue.',
): Promise<UserSession> {
  const auth = createAuth();
  const headers = getRequestHeaders();
  const result = await auth.api.getSession({ headers });

  if (!result?.user) {
    throw new Error(unauthorizedMessage);
  }

  return {
    id: result.user.id,
    email: result.user.email,
    name: result.user.name,
    createdAt:
      result.user.createdAt instanceof Date
        ? result.user.createdAt.toISOString()
        : String(result.user.createdAt),
  };
}
