/**
 * Explicit Finite State Machine for Document Editing, Offline Drafts, and Autosave Sync.
 *
 * Replaces implicit boolean combinations (`isSynced`, `isSaving`, `hasHydratedDocRef`, `lastSavedRef`)
 * and eliminates two real bugs:
 * 1. Stale save overwrite: editing while a save is in-flight increments `revision`, so when the
 *    older `inFlightRevision` finishes, the machine transitions to `dirty` (not `synced`) and keeps
 *    the newer local draft intact.
 * 2. Infinite retry / keystroke storm: `error` is a distinct state from `dirty` and `offline_dirty`,
 *    so a failed save does not loop endlessly, and reconnection only triggers sync from `offline_dirty`.
 */

export interface DocumentSnapshot {
  readonly title: string;
  readonly rawContent: string;
}

export type DocumentSyncStatus =
  | 'hydrating'
  | 'synced'
  | 'dirty'
  | 'saving'
  | 'offline_dirty'
  | 'error';

export interface DocumentSyncState {
  readonly status: DocumentSyncStatus;
  readonly docId: string | null;
  readonly title: string;
  readonly rawContent: string;
  readonly lastSaved: DocumentSnapshot;
  readonly revision: number;
  readonly inFlightRevision: number | null;
  readonly errorMessage: string | null;
}

export type DocumentSyncEvent =
  | {
      readonly type: 'HYDRATE';
      readonly docId: string;
      readonly title: string;
      readonly rawContent: string;
      readonly lastSaved: DocumentSnapshot;
      readonly hasPendingLocalDraft: boolean;
      readonly isOnline: boolean;
    }
  | { readonly type: 'RESET' }
  | { readonly type: 'EDIT_TITLE'; readonly title: string; readonly isOnline: boolean }
  | { readonly type: 'EDIT_CONTENT'; readonly rawContent: string; readonly isOnline: boolean }
  | { readonly type: 'SAVE_STARTED'; readonly revision: number }
  | {
      readonly type: 'SAVE_SUCCEEDED';
      readonly revision: number;
      readonly savedSnapshot: DocumentSnapshot;
      readonly isOnline: boolean;
    }
  | {
      readonly type: 'SAVE_FAILED';
      readonly revision: number;
      readonly message: string;
      readonly isOnline: boolean;
    }
  | { readonly type: 'CONNECTIVITY_CHANGED'; readonly isOnline: boolean };

export function createInitialDocumentSyncState(
  docId: string | null = null,
  initialSnapshot: DocumentSnapshot = { title: '', rawContent: '' },
): DocumentSyncState {
  return {
    status: 'hydrating',
    docId,
    title: initialSnapshot.title,
    rawContent: initialSnapshot.rawContent,
    lastSaved: initialSnapshot,
    revision: 0,
    inFlightRevision: null,
    errorMessage: null,
  };
}

function matchesSnapshot(
  title: string,
  rawContent: string,
  snapshot: DocumentSnapshot,
): boolean {
  return title === snapshot.title && rawContent === snapshot.rawContent;
}

function transitionAfterEdit(
  state: DocumentSyncState,
  nextTitle: string,
  nextContent: string,
  isOnline: boolean,
): DocumentSyncState {
  if (state.title === nextTitle && state.rawContent === nextContent) {
    return state;
  }

  const nextRevision = state.revision + 1;
  const isClean = matchesSnapshot(nextTitle, nextContent, state.lastSaved);

  if (state.status === 'saving') {
    return {
      ...state,
      title: nextTitle,
      rawContent: nextContent,
      revision: nextRevision,
      errorMessage: null,
    };
  }

  return {
    ...state,
    status: isClean ? 'synced' : isOnline ? 'dirty' : 'offline_dirty',
    title: nextTitle,
    rawContent: nextContent,
    revision: nextRevision,
    errorMessage: null,
  };
}

export function documentSyncReducer(
  state: DocumentSyncState,
  event: DocumentSyncEvent,
): DocumentSyncState {
  switch (event.type) {
    case 'RESET':
      return createInitialDocumentSyncState();

    case 'HYDRATE': {
      const isClean =
        !event.hasPendingLocalDraft &&
        matchesSnapshot(event.title, event.rawContent, event.lastSaved);
      const status: DocumentSyncStatus = isClean
        ? 'synced'
        : event.isOnline
          ? 'dirty'
          : 'offline_dirty';

      return {
        status,
        docId: event.docId,
        title: event.title,
        rawContent: event.rawContent,
        lastSaved: event.lastSaved,
        revision: 1,
        inFlightRevision: null,
        errorMessage: null,
      };
    }

    case 'EDIT_TITLE':
      return transitionAfterEdit(state, event.title, state.rawContent, event.isOnline);

    case 'EDIT_CONTENT':
      return transitionAfterEdit(state, state.title, event.rawContent, event.isOnline);

    case 'SAVE_STARTED':
      if (state.status === 'hydrating') {
        return state;
      }
      return {
        ...state,
        status: 'saving',
        inFlightRevision: event.revision,
        errorMessage: null,
      };

    case 'SAVE_SUCCEEDED': {
      // Ignore stale responses if a newer save was started or document changed
      if (state.inFlightRevision !== null && event.revision < state.inFlightRevision) {
        return state;
      }

      const hasNewerEdits =
        state.revision > event.revision &&
        !matchesSnapshot(state.title, state.rawContent, event.savedSnapshot);

      return {
        ...state,
        status: hasNewerEdits
          ? event.isOnline
            ? 'dirty'
            : 'offline_dirty'
          : 'synced',
        lastSaved: event.savedSnapshot,
        inFlightRevision: null,
        errorMessage: null,
      };
    }

    case 'SAVE_FAILED': {
      if (state.inFlightRevision !== null && event.revision < state.inFlightRevision) {
        return state;
      }

      return {
        ...state,
        status: event.isOnline ? 'error' : 'offline_dirty',
        inFlightRevision: null,
        errorMessage: event.message,
      };
    }

    case 'CONNECTIVITY_CHANGED': {
      if (!event.isOnline) {
        if (state.status === 'dirty' || state.status === 'error') {
          return { ...state, status: 'offline_dirty', errorMessage: null };
        }
        return state;
      }

      // Transitioning back online with unsaved offline edits
      if (state.status === 'offline_dirty') {
        return { ...state, status: 'dirty', errorMessage: null };
      }
      return state;
    }
  }
}

export function isDocumentSynced(state: DocumentSyncState): boolean {
  return state.status === 'synced' || state.status === 'hydrating';
}

export function isDocumentSaving(state: DocumentSyncState): boolean {
  return state.status === 'saving';
}

export function shouldScheduleAutosave(state: DocumentSyncState): boolean {
  return state.status === 'dirty';
}
