import { useCallback, useEffect, useReducer, useRef } from 'react';
import {
  normalizeDocumentTitle,
  type MarkdownDocument,
} from '../domain/entities/document';
import {
  createInitialDocumentSyncState,
  documentSyncReducer,
  isDocumentSaving,
  isDocumentSynced,
  shouldScheduleAutosave,
  type DocumentSyncState,
} from '../domain/state-machines/document-sync.machine';
import {
  clearLocalDraft,
  loadLocalDraft,
  saveLocalDraft,
} from '../infrastructure/browser/local-drafts.storage';

export interface SaveDocumentAdapter {
  (input: {
    readonly id: string;
    readonly title: string;
    readonly rawContent: string;
  }): Promise<{ readonly success: true; readonly updatedAt: string }>;
}

interface UseDocumentSyncOptions {
  readonly docId: string;
  readonly serverDoc: MarkdownDocument | null;
  readonly isOnline: boolean;
  readonly saveDocument: SaveDocumentAdapter;
  readonly onSynced: (updated: {
    readonly id: string;
    readonly title: string;
    readonly rawContent: string;
    readonly updatedAt: string;
  }) => void;
  readonly onToast: (type: 'success' | 'error', message: string) => void;
  readonly autosaveDelayMs?: number;
}

export function useDocumentSync({
  docId,
  serverDoc,
  isOnline,
  saveDocument,
  onSynced,
  onToast,
  autosaveDelayMs = 900,
}: UseDocumentSyncOptions): {
  readonly state: DocumentSyncState;
  readonly isSynced: boolean;
  readonly isSaving: boolean;
  readonly setTitle: (nextTitle: string) => void;
  readonly setRawContent: (nextContent: string) => void;
  readonly manualSave: () => void;
} {
  const [state, dispatch] = useReducer(
    documentSyncReducer,
    undefined,
    () =>
      createInitialDocumentSyncState(docId, {
        title: serverDoc?.title ?? '',
        rawContent: serverDoc?.rawContent ?? '',
      }),
  );

  const stateRef = useRef(state);
  stateRef.current = state;

  const isOnlineRef = useRef(isOnline);
  isOnlineRef.current = isOnline;

  const prevOnlineRef = useRef(isOnline);

  // Hydrate when switching documents or receiving fresh server document
  useEffect(() => {
    if (!serverDoc) {
      dispatch({ type: 'RESET' });
      return;
    }

    const draft = loadLocalDraft(docId);
    const hasNewerLocalDraft = Boolean(draft && draft.updatedAt > serverDoc.updatedAt);

    dispatch({
      type: 'HYDRATE',
      docId,
      title: hasNewerLocalDraft && draft ? draft.title : serverDoc.title,
      rawContent: hasNewerLocalDraft && draft ? draft.rawContent : serverDoc.rawContent,
      lastSaved: {
        title: serverDoc.title,
        rawContent: serverDoc.rawContent,
      },
      hasPendingLocalDraft: hasNewerLocalDraft,
      isOnline: isOnlineRef.current,
    });
  }, [docId, serverDoc]);

  const persistCurrentRevision = useCallback(
    async (showToastOnSuccess: boolean) => {
      if (!serverDoc) return;

      const snapshot = stateRef.current;
      if (snapshot.status === 'hydrating' || snapshot.docId !== docId) {
        return;
      }

      const targetRevision = snapshot.revision;
      const targetTitle = snapshot.title;
      const targetContent = snapshot.rawContent;

      saveLocalDraft({
        id: docId,
        title: targetTitle,
        rawContent: targetContent,
        updatedAt: new Date().toISOString(),
      });

      if (!isOnlineRef.current) {
        dispatch({ type: 'CONNECTIVITY_CHANGED', isOnline: false });
        return;
      }

      dispatch({ type: 'SAVE_STARTED', revision: targetRevision });

      try {
        const cleanTitle = normalizeDocumentTitle(targetTitle, 'Untitled note');
        const result = await saveDocument({
          id: docId,
          title: cleanTitle,
          rawContent: targetContent,
        });

        // Only clear local draft if the user has not typed newer edits while this save was in flight
        if (stateRef.current.revision === targetRevision) {
          clearLocalDraft(docId);
        }

        dispatch({
          type: 'SAVE_SUCCEEDED',
          revision: targetRevision,
          savedSnapshot: { title: targetTitle, rawContent: targetContent },
          isOnline: isOnlineRef.current,
        });

        onSynced({
          id: docId,
          title: cleanTitle,
          rawContent: targetContent,
          updatedAt: result.updatedAt,
        });

        if (showToastOnSuccess) {
          onToast('success', 'Saved');
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? `Could not save online right now: ${err.message}`
            : 'Could not save online right now. Your changes are kept on this device.';

        dispatch({
          type: 'SAVE_FAILED',
          revision: targetRevision,
          message,
          isOnline: isOnlineRef.current,
        });

        onToast('error', message);
      }
    },
    [docId, onSynced, onToast, saveDocument, serverDoc],
  );

  // React to online/offline transitions
  useEffect(() => {
    if (prevOnlineRef.current === isOnline) return;
    const wasOffline = !prevOnlineRef.current;
    prevOnlineRef.current = isOnline;

    dispatch({ type: 'CONNECTIVITY_CHANGED', isOnline });

    if (wasOffline && isOnline && stateRef.current.status === 'offline_dirty') {
      void persistCurrentRevision(false);
    }
  }, [isOnline, persistCurrentRevision]);

  // Debounced autosave when in `dirty` state
  useEffect(() => {
    if (!serverDoc || !shouldScheduleAutosave(state)) return;

    const timer = window.setTimeout(() => {
      void persistCurrentRevision(false);
    }, autosaveDelayMs);

    return () => window.clearTimeout(timer);
  }, [autosaveDelayMs, persistCurrentRevision, serverDoc, state]);

  const setTitle = useCallback((nextTitle: string) => {
    dispatch({
      type: 'EDIT_TITLE',
      title: nextTitle,
      isOnline: isOnlineRef.current,
    });
  }, []);

  const setRawContent = useCallback((nextContent: string) => {
    dispatch({
      type: 'EDIT_CONTENT',
      rawContent: nextContent,
      isOnline: isOnlineRef.current,
    });
  }, []);

  const manualSave = useCallback(() => {
    void persistCurrentRevision(true);
  }, [persistCurrentRevision]);

  return {
    state,
    isSynced: isDocumentSynced(state),
    isSaving: isDocumentSaving(state),
    setTitle,
    setRawContent,
    manualSave,
  };
}
