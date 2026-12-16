import { API_TOKEN_PREFIX } from '../../domain/entities/api-token';
import type {
  Clock,
  IdGenerator,
  SecretHasher,
  TokenGenerator,
} from '../../domain/repositories/ports';

function randomBase64Url(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Generates cryptographically strong 192-bit URL-safe tokens (32 base64url chars).
 * Completely independent from internal IDs to prevent enumeration/IDOR.
 */
export const webCryptoTokenGenerator: TokenGenerator = {
  generateShareToken(): string {
    return randomBase64Url(24);
  },
  generateApiToken(): string {
    return `${API_TOKEN_PREFIX}${randomBase64Url(24)}`;
  },
};

export const webCryptoSecretHasher: SecretHasher = {
  async sha256Hex(value: string): Promise<string> {
    const encoded = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    const bytes = new Uint8Array(digest);
    let hex = '';
    for (const byte of bytes) {
      hex += byte.toString(16).padStart(2, '0');
    }
    return hex;
  },
};

export const webCryptoIdGenerator: IdGenerator = {
  nextId(): string {
    return crypto.randomUUID();
  },
};

export const systemClock: Clock = {
  nowMs(): number {
    return Date.now();
  },
  nowIso(): string {
    return new Date().toISOString();
  },
};
