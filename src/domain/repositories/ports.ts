export interface TokenGenerator {
  generateShareToken(): string;
}

export interface IdGenerator {
  nextId(): string;
}

export interface Clock {
  nowMs(): number;
  nowIso(): string;
}
