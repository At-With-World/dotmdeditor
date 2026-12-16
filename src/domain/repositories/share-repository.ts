import type { PublicSharedDocument } from '../entities/document';
import type { DocumentShareRecord } from '../entities/share';

export interface ActiveShareSummary {
  readonly documentId: string;
  readonly isActive: boolean;
  readonly expiresAt: string | null;
}

export interface PublicShareLookupResult {
  readonly document: PublicSharedDocument;
  readonly isActive: boolean;
}

export interface ShareRepository {
  listActiveByUser(userId: string): Promise<ActiveShareSummary[]>;
  findByDocumentForUser(
    documentId: string,
    userId: string,
  ): Promise<DocumentShareRecord | null>;
  findActiveByDocumentForUser(
    documentId: string,
    userId: string,
  ): Promise<DocumentShareRecord | null>;
  create(record: DocumentShareRecord): Promise<void>;
  updateExpiry(params: {
    readonly id: string;
    readonly userId: string;
    readonly expiresAt: string | null;
    readonly updatedAt: string;
  }): Promise<void>;
  updateAllowDownload(params: {
    readonly id: string;
    readonly userId: string;
    readonly allowDownload: boolean;
    readonly updatedAt: string;
  }): Promise<void>;
  updateAllowDownloadPdf(params: {
    readonly id: string;
    readonly userId: string;
    readonly allowDownloadPdf: boolean;
    readonly updatedAt: string;
  }): Promise<void>;
  updateToken(params: {
    readonly id: string;
    readonly userId: string;
    readonly shareToken: string;
    readonly updatedAt: string;
  }): Promise<void>;
  deleteByIdForUser(id: string, userId: string): Promise<void>;
  deleteByDocumentForUser(documentId: string, userId: string): Promise<void>;
  findPublicDocumentByToken(token: string): Promise<PublicShareLookupResult | null>;
}
