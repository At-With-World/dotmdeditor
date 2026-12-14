import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { drizzle } from 'drizzle-orm/d1';
import { env } from 'cloudflare:workers';
import * as schema from '../shared/db/schema';

export interface WorkerEnv {
  readonly DB: D1Database;
  readonly BETTER_AUTH_SECRET?: string;
  readonly BETTER_AUTH_URL?: string;
}

export function getWorkerEnv(): WorkerEnv {
  const workerEnv = env as unknown as WorkerEnv;
  if (!workerEnv?.DB) {
    throw new Error('Critical: Cloudflare D1 Database binding "DB" is not available.');
  }
  return workerEnv;
}

export function createAuth(requestUrl?: string) {
  const workerEnv = getWorkerEnv();
  const db = drizzle(workerEnv.DB, { schema });

  let derivedBaseURL = workerEnv.BETTER_AUTH_URL;
  if (!derivedBaseURL && requestUrl) {
    try {
      derivedBaseURL = new URL(requestUrl).origin;
    } catch {
      derivedBaseURL = 'https://dotmdeditor.atwithworld.com';
    }
  }

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
    },
    secret:
      workerEnv.BETTER_AUTH_SECRET ??
      'dotmdeditor-dev-fallback-secret-replace-in-production-32chars',
    baseURL: derivedBaseURL ?? 'https://dotmdeditor.atwithworld.com',
    trustedOrigins: [
      'https://dotmdeditor.atwithworld.com',
      'https://atwithworld.com',
      'https://www.atwithworld.com',
      'http://localhost:5173',
      'http://localhost:3000',
    ],
  });
}
