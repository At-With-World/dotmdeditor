export type { LocalDraft } from '../domain/entities/document';
export {
  saveLocalDraft,
  loadLocalDraft,
  clearLocalDraft,
} from '../infrastructure/browser/local-drafts.storage';
