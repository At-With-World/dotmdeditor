export interface TokenGenerator {
  generateShareToken(): string;
  generateApiToken(): string;
}

export interface SecretHasher {
  sha256Hex(value: string): Promise<string>;
}

export interface IdGenerator {
  nextId(): string;
}

export interface Clock {
  nowMs(): number;
  nowIso(): string;
}
