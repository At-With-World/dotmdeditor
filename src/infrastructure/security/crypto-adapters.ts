import type { Clock, IdGenerator, TokenGenerator } from '../../domain/repositories/ports';

/**
 * Generates a cryptographically strong 192-bit URL-safe token (32 base64url chars).
 * Completely independent from internal document IDs to prevent enumeration/IDOR.
 */
export const webCryptoTokenGenerator: TokenGenerator = {
  generateShareToken(): string {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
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
