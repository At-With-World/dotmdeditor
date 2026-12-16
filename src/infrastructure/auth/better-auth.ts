import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { drizzle } from 'drizzle-orm/d1';
import { env } from 'cloudflare:workers';
import * as schema from '../db/schema';

export interface WorkerEnv {
  readonly DB: D1Database;
  readonly ASSETS_BUCKET?: R2Bucket;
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

export function getAssetsBucket(): R2Bucket {
  const workerEnv = getWorkerEnv();
  if (!workerEnv.ASSETS_BUCKET) {
    throw new Error(
      'Cloudflare R2 bucket binding "ASSETS_BUCKET" is not configured.',
    );
  }
  return workerEnv.ASSETS_BUCKET;
}

const PRODUCTION_ORIGINS = [
  'https://dotmdeditor.atwithworld.com',
  'https://atwithworld.com',
  'https://www.atwithworld.com',
] as const;

const LOCAL_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
] as const;

const ALL_KNOWN_ORIGINS: readonly string[] = [
  ...PRODUCTION_ORIGINS,
  ...LOCAL_DEV_ORIGINS,
];

const DEFAULT_BASE_URL = 'https://dotmdeditor.atwithworld.com';
const MIN_SECRET_LENGTH = 32;

function isLocalDevOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

export function createAuth(requestUrl?: string) {
  const workerEnv = getWorkerEnv();
  const db = drizzle(workerEnv.DB, { schema });

  const configuredSecret = workerEnv.BETTER_AUTH_SECRET?.trim();
  if (!configuredSecret || configuredSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `Critical: BETTER_AUTH_SECRET must be configured with at least ${MIN_SECRET_LENGTH} characters.`,
    );
  }

  let derivedBaseURL = workerEnv.BETTER_AUTH_URL?.trim() || undefined;
  if (!derivedBaseURL && requestUrl) {
    try {
      const candidateOrigin = new URL(requestUrl).origin;
      if (ALL_KNOWN_ORIGINS.includes(candidateOrigin)) {
        derivedBaseURL = candidateOrigin;
      }
    } catch {
      derivedBaseURL = DEFAULT_BASE_URL;
    }
  }

  const baseURL = derivedBaseURL ?? DEFAULT_BASE_URL;
  const trustedOrigins = isLocalDevOrigin(baseURL)
    ? [...PRODUCTION_ORIGINS, ...LOCAL_DEV_ORIGINS]
    : [...PRODUCTION_ORIGINS];

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
    },
    secret: configuredSecret,
    baseURL,
    trustedOrigins,
  });
}
