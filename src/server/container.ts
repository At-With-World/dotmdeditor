import { drizzle } from 'drizzle-orm/d1';
import {
  createDocumentUseCases,
  type DocumentUseCases,
} from '../application/documents/document.use-cases';
import {
  createFolderUseCases,
  type FolderUseCases,
} from '../application/folders/folder.use-cases';
import {
  createImportUseCases,
  type ImportUseCases,
} from '../application/imports/import.use-cases';
import {
  createShareUseCases,
  type ShareUseCases,
} from '../application/shares/share.use-cases';
import { getWorkerEnv } from '../infrastructure/auth/better-auth';
import { createD1DocumentRepository } from '../infrastructure/db/d1-document.repository';
import { createD1FolderRepository } from '../infrastructure/db/d1-folder.repository';
import { createD1ShareRepository } from '../infrastructure/db/d1-share.repository';
import {
  systemClock,
  webCryptoIdGenerator,
  webCryptoTokenGenerator,
} from '../infrastructure/security/crypto-adapters';

export interface ServerContainer {
  readonly documents: DocumentUseCases;
  readonly folders: FolderUseCases;
  readonly shares: ShareUseCases;
  readonly imports: ImportUseCases;
}

/**
 * Composition root for Cloudflare Workers requests.
 * Wires D1 repositories and Web Crypto adapters into pure Application Use Cases.
 */
export function createServerContainer(): ServerContainer {
  const { DB } = getWorkerEnv();
  const db = drizzle(DB);

  const documentRepo = createD1DocumentRepository(db);
  const folderRepo = createD1FolderRepository(db);
  const shareRepo = createD1ShareRepository(db);

  return {
    documents: createDocumentUseCases({
      documentRepo,
      folderRepo,
      idGenerator: webCryptoIdGenerator,
      clock: systemClock,
    }),
    folders: createFolderUseCases({
      folderRepo,
      documentRepo,
      idGenerator: webCryptoIdGenerator,
      clock: systemClock,
    }),
    shares: createShareUseCases({
      shareRepo,
      documentRepo,
      tokenGenerator: webCryptoTokenGenerator,
      idGenerator: webCryptoIdGenerator,
      clock: systemClock,
    }),
    imports: createImportUseCases({
      documentRepo,
      folderRepo,
      idGenerator: webCryptoIdGenerator,
      clock: systemClock,
    }),
  };
}
