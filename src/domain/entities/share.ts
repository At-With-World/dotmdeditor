export type ShareExpiryOption = 'never' | '24h' | '7d' | '30d';

export interface DocumentShareRecord {
  readonly id: string;
  readonly documentId: string;
  readonly userId: string;
  readonly shareToken: string;
  readonly isActive: boolean;
  readonly allowDownload: boolean;
  readonly allowDownloadPdf: boolean;
  readonly expiresAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DocumentShareInfo {
  readonly documentId: string;
  readonly shareToken: string;
  readonly isActive: boolean;
  readonly allowDownload: boolean;
  readonly allowDownloadPdf: boolean;
  readonly expiresAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export const SHARE_TOKEN_REGEX = /^[A-Za-z0-9_-]{24,64}$/;

const EXPIRY_HOURS: Record<Exclude<ShareExpiryOption, 'never'>, number> = {
  '24h': 24,
  '7d': 24 * 7,
  '30d': 24 * 30,
};

export function isValidShareToken(token: string): boolean {
  return SHARE_TOKEN_REGEX.test(token.trim());
}

export function computeShareExpiresAt(
  expiry: ShareExpiryOption,
  nowMs: number = Date.now(),
): string | null {
  if (expiry === 'never') {
    return null;
  }
  return new Date(nowMs + EXPIRY_HOURS[expiry] * 60 * 60 * 1000).toISOString();
}

export function isShareExpired(
  expiresAt: string | null,
  nowIso: string = new Date().toISOString(),
): boolean {
  if (!expiresAt) return false;
  return expiresAt <= nowIso;
}

export function toDocumentShareInfo(record: DocumentShareRecord): DocumentShareInfo {
  return {
    documentId: record.documentId,
    shareToken: record.shareToken,
    isActive: record.isActive,
    allowDownload: record.allowDownload,
    allowDownloadPdf: record.allowDownloadPdf,
    expiresAt: record.expiresAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}
