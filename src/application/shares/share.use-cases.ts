import type { PublicSharedDocument } from '../../domain/entities/document';
import {
  computeShareExpiresAt,
  isShareExpired,
  isValidShareToken,
  toDocumentShareInfo,
  type DocumentShareInfo,
  type DocumentShareRecord,
  type ShareExpiryOption,
} from '../../domain/entities/share.ts';
import type { DocumentRepository } from '../../domain/repositories/document-repository';
import type { Clock, IdGenerator, TokenGenerator } from '../../domain/repositories/ports';
import type { ShareRepository } from '../../domain/repositories/share-repository';

export interface ShareUseCaseDeps {
  readonly shareRepo: ShareRepository;
  readonly documentRepo: DocumentRepository;
  readonly tokenGenerator: TokenGenerator;
  readonly idGenerator: IdGenerator;
  readonly clock: Clock;
}

export function createShareUseCases(deps: ShareUseCaseDeps) {
  const { shareRepo, documentRepo, tokenGenerator, idGenerator, clock } = deps;

  async function assertDocumentOwnership(documentId: string, userId: string): Promise<void> {
    const exists = await documentRepo.existsForUser(documentId, userId);
    if (!exists) {
      throw new Error('Document not found or you do not have permission to share it.');
    }
  }

  return {
    async listSharedDocumentIds(userId: string): Promise<string[]> {
      const rows = await shareRepo.listActiveByUser(userId);
      const nowIso = clock.nowIso();
      return rows
        .filter((row) => row.isActive && !isShareExpired(row.expiresAt, nowIso))
        .map((row) => row.documentId);
    },

    async getDocumentShare(
      userId: string,
      documentId: string,
    ): Promise<DocumentShareInfo | null> {
      await assertDocumentOwnership(documentId, userId);

      const share = await shareRepo.findByDocumentForUser(documentId, userId);
      if (!share || !share.isActive) {
        return null;
      }

      if (isShareExpired(share.expiresAt, clock.nowIso())) {
        await shareRepo.deleteByIdForUser(share.id, userId);
        return null;
      }

      return toDocumentShareInfo(share);
    },

    async enableDocumentShare(
      userId: string,
      input: {
        readonly documentId: string;
        readonly expiry: ShareExpiryOption;
        readonly allowDownload?: boolean;
        readonly allowDownloadPdf?: boolean;
      },
    ): Promise<DocumentShareInfo> {
      await assertDocumentOwnership(input.documentId, userId);

      const nowIso = clock.nowIso();
      const expiresAt = computeShareExpiresAt(input.expiry, clock.nowMs());
      const allowDownload = input.allowDownload ?? false;
      const allowDownloadPdf = input.allowDownloadPdf ?? false;
      const existing = await shareRepo.findByDocumentForUser(input.documentId, userId);

      if (existing && existing.isActive && !isShareExpired(existing.expiresAt, nowIso)) {
        await shareRepo.updateExpiry({
          id: existing.id,
          userId,
          expiresAt,
          updatedAt: nowIso,
        });
        if (input.allowDownload !== undefined && input.allowDownload !== existing.allowDownload) {
          await shareRepo.updateAllowDownload({
            id: existing.id,
            userId,
            allowDownload: input.allowDownload,
            updatedAt: nowIso,
          });
        }
        if (
          input.allowDownloadPdf !== undefined &&
          input.allowDownloadPdf !== existing.allowDownloadPdf
        ) {
          await shareRepo.updateAllowDownloadPdf({
            id: existing.id,
            userId,
            allowDownloadPdf: input.allowDownloadPdf,
            updatedAt: nowIso,
          });
        }
        return {
          documentId: existing.documentId,
          shareToken: existing.shareToken,
          isActive: true,
          allowDownload: input.allowDownload ?? existing.allowDownload,
          allowDownloadPdf: input.allowDownloadPdf ?? existing.allowDownloadPdf,
          expiresAt,
          createdAt: existing.createdAt,
          updatedAt: nowIso,
        };
      }

      if (existing) {
        await shareRepo.deleteByIdForUser(existing.id, userId);
      }

      const newShare: DocumentShareRecord = {
        id: idGenerator.nextId(),
        documentId: input.documentId,
        userId,
        shareToken: tokenGenerator.generateShareToken(),
        isActive: true,
        allowDownload,
        allowDownloadPdf,
        expiresAt,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await shareRepo.create(newShare);
      return toDocumentShareInfo(newShare);
    },

    async updateShareExpiry(
      userId: string,
      input: { readonly documentId: string; readonly expiry: ShareExpiryOption },
    ): Promise<DocumentShareInfo> {
      await assertDocumentOwnership(input.documentId, userId);

      const existing = await shareRepo.findActiveByDocumentForUser(
        input.documentId,
        userId,
      );
      const nowIso = clock.nowIso();
      if (!existing) {
        throw new Error('Public sharing is not active for this document.');
      }
      if (isShareExpired(existing.expiresAt, nowIso)) {
        await shareRepo.deleteByIdForUser(existing.id, userId);
        throw new Error('Public sharing is not active for this document.');
      }

      const expiresAt = computeShareExpiresAt(input.expiry, clock.nowMs());

      await shareRepo.updateExpiry({
        id: existing.id,
        userId,
        expiresAt,
        updatedAt: nowIso,
      });

      return {
        documentId: existing.documentId,
        shareToken: existing.shareToken,
        isActive: true,
        allowDownload: existing.allowDownload,
        allowDownloadPdf: existing.allowDownloadPdf,
        expiresAt,
        createdAt: existing.createdAt,
        updatedAt: nowIso,
      };
    },

    async updateShareAllowDownload(
      userId: string,
      input: { readonly documentId: string; readonly allowDownload: boolean },
    ): Promise<DocumentShareInfo> {
      await assertDocumentOwnership(input.documentId, userId);

      const existing = await shareRepo.findActiveByDocumentForUser(
        input.documentId,
        userId,
      );
      const nowIso = clock.nowIso();
      if (!existing) {
        throw new Error('Public sharing is not active for this document.');
      }
      if (isShareExpired(existing.expiresAt, nowIso)) {
        await shareRepo.deleteByIdForUser(existing.id, userId);
        throw new Error('Public sharing is not active for this document.');
      }

      await shareRepo.updateAllowDownload({
        id: existing.id,
        userId,
        allowDownload: input.allowDownload,
        updatedAt: nowIso,
      });

      return {
        documentId: existing.documentId,
        shareToken: existing.shareToken,
        isActive: true,
        allowDownload: input.allowDownload,
        allowDownloadPdf: existing.allowDownloadPdf,
        expiresAt: existing.expiresAt,
        createdAt: existing.createdAt,
        updatedAt: nowIso,
      };
    },

    async updateShareAllowDownloadPdf(
      userId: string,
      input: { readonly documentId: string; readonly allowDownloadPdf: boolean },
    ): Promise<DocumentShareInfo> {
      await assertDocumentOwnership(input.documentId, userId);

      const existing = await shareRepo.findActiveByDocumentForUser(
        input.documentId,
        userId,
      );
      const nowIso = clock.nowIso();
      if (!existing) {
        throw new Error('Public sharing is not active for this document.');
      }
      if (isShareExpired(existing.expiresAt, nowIso)) {
        await shareRepo.deleteByIdForUser(existing.id, userId);
        throw new Error('Public sharing is not active for this document.');
      }

      await shareRepo.updateAllowDownloadPdf({
        id: existing.id,
        userId,
        allowDownloadPdf: input.allowDownloadPdf,
        updatedAt: nowIso,
      });

      return {
        documentId: existing.documentId,
        shareToken: existing.shareToken,
        isActive: true,
        allowDownload: existing.allowDownload,
        allowDownloadPdf: input.allowDownloadPdf,
        expiresAt: existing.expiresAt,
        createdAt: existing.createdAt,
        updatedAt: nowIso,
      };
    },

    async regenerateShareToken(
      userId: string,
      documentId: string,
    ): Promise<DocumentShareInfo> {
      await assertDocumentOwnership(documentId, userId);

      const existing = await shareRepo.findActiveByDocumentForUser(documentId, userId);
      const nowIso = clock.nowIso();
      if (!existing) {
        throw new Error('Public sharing is not active for this document.');
      }
      if (isShareExpired(existing.expiresAt, nowIso)) {
        await shareRepo.deleteByIdForUser(existing.id, userId);
        throw new Error('Public sharing is not active for this document.');
      }

      const nextToken = tokenGenerator.generateShareToken();

      await shareRepo.updateToken({
        id: existing.id,
        userId,
        shareToken: nextToken,
        updatedAt: nowIso,
      });

      return {
        documentId: existing.documentId,
        shareToken: nextToken,
        isActive: true,
        allowDownload: existing.allowDownload,
        allowDownloadPdf: existing.allowDownloadPdf,
        expiresAt: existing.expiresAt,
        createdAt: existing.createdAt,
        updatedAt: nowIso,
      };
    },

    async revokeDocumentShare(
      userId: string,
      documentId: string,
    ): Promise<{ readonly success: true }> {
      await assertDocumentOwnership(documentId, userId);
      await shareRepo.deleteByDocumentForUser(documentId, userId);
      return { success: true };
    },

    async getPublicDocumentByToken(token: string): Promise<PublicSharedDocument | null> {
      const trimmed = token.trim();
      if (!isValidShareToken(trimmed)) {
        return null;
      }

      const result = await shareRepo.findPublicDocumentByToken(trimmed);
      if (
        !result ||
        !result.isActive ||
        isShareExpired(result.document.expiresAt, clock.nowIso())
      ) {
        return null;
      }

      return result.document;
    },
  };
}

export type ShareUseCases = ReturnType<typeof createShareUseCases>;
