import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialDocumentSyncState,
  documentSyncReducer,
  isDocumentSaving,
  isDocumentSynced,
  shouldScheduleAutosave,
} from '../document-sync.machine.ts';
import {
  createInitialShareModalState,
  shareModalReducer,
} from '../share-modal.machine.ts';
import {
  apiTokensModalReducer,
  createInitialApiTokensModalState,
} from '../api-tokens-modal.machine.ts';
import {
  INITIAL_SIDEBAR_INTERACTION_STATE,
  sidebarInteractionReducer,
} from '../sidebar-interaction.machine.ts';
import {
  authFormReducer,
  INITIAL_AUTH_FORM_STATE,
} from '../auth-form.machine.ts';
import {
  INITIAL_MERMAID_RENDER_STATE,
  mermaidRenderReducer,
} from '../mermaid-render.machine.ts';
import {
  EXPANDED_MAX_ZOOM,
  EXPANDED_MIN_ZOOM,
  INITIAL_MERMAID_VIEWER_STATE,
  INLINE_MAX_ZOOM,
  INLINE_MIN_ZOOM,
  mermaidViewerReducer,
} from '../mermaid-viewer.machine.ts';
import {
  clipboardReducer,
  INITIAL_CLIPBOARD_STATE,
} from '../clipboard.machine.ts';
import {
  folderCreationReducer,
  INITIAL_FOLDER_CREATION_STATE,
} from '../folder-creation.machine.ts';
import {
  actionFeedbackReducer,
  INITIAL_ACTION_FEEDBACK_STATE,
} from '../action-feedback.machine.ts';
import {
  helpModalReducer,
  INITIAL_HELP_MODAL_STATE,
} from '../help-modal.machine.ts';
import {
  getActiveFilterCount,
  hasActiveFilters,
  INITIAL_TABLE_FILTER_STATE,
  matchesColumnFilters,
  tableFilterReducer,
} from '../table-filter.machine.ts';

describe('documentSyncReducer', () => {
  it('hydrates cleanly and transitions through edit -> save -> synced', () => {
    let state = createInitialDocumentSyncState('doc-1');
    state = documentSyncReducer(state, {
      type: 'HYDRATE',
      docId: 'doc-1',
      title: 'Hello',
      rawContent: 'Body',
      lastSaved: { title: 'Hello', rawContent: 'Body' },
      hasPendingLocalDraft: false,
      isOnline: true,
    });
    assert.equal(state.status, 'synced');
    assert.equal(isDocumentSynced(state), true);

    state = documentSyncReducer(state, {
      type: 'EDIT_CONTENT',
      rawContent: 'Body updated',
      isOnline: true,
    });
    assert.equal(state.status, 'dirty');
    assert.equal(shouldScheduleAutosave(state), true);

    const rev = state.revision;
    state = documentSyncReducer(state, { type: 'SAVE_STARTED', revision: rev });
    assert.equal(state.status, 'saving');
    assert.equal(isDocumentSaving(state), true);

    state = documentSyncReducer(state, {
      type: 'SAVE_SUCCEEDED',
      revision: rev,
      savedSnapshot: { title: 'Hello', rawContent: 'Body updated' },
      isOnline: true,
    });
    assert.equal(state.status, 'synced');
    assert.equal(isDocumentSynced(state), true);
  });

  it('keeps state dirty if user edits while a save is in-flight (no stale overwrite)', () => {
    let state = documentSyncReducer(createInitialDocumentSyncState('doc-1'), {
      type: 'HYDRATE',
      docId: 'doc-1',
      title: 'Note',
      rawContent: 'v1',
      lastSaved: { title: 'Note', rawContent: 'v1' },
      hasPendingLocalDraft: false,
      isOnline: true,
    });

    state = documentSyncReducer(state, {
      type: 'EDIT_CONTENT',
      rawContent: 'v2',
      isOnline: true,
    });
    const inFlightRev = state.revision;
    state = documentSyncReducer(state, { type: 'SAVE_STARTED', revision: inFlightRev });

    // User types v3 while v2 is still saving
    state = documentSyncReducer(state, {
      type: 'EDIT_CONTENT',
      rawContent: 'v3',
      isOnline: true,
    });
    assert.equal(state.status, 'saving');
    assert.ok(state.revision > inFlightRev);

    // v2 save resolves
    state = documentSyncReducer(state, {
      type: 'SAVE_SUCCEEDED',
      revision: inFlightRev,
      savedSnapshot: { title: 'Note', rawContent: 'v2' },
      isOnline: true,
    });
    assert.equal(state.status, 'dirty');
    assert.equal(state.rawContent, 'v3');
    assert.equal(shouldScheduleAutosave(state), true);
  });

  it('transitions to error on online failure without scheduling an infinite autosave loop', () => {
    let state = documentSyncReducer(createInitialDocumentSyncState('doc-1'), {
      type: 'HYDRATE',
      docId: 'doc-1',
      title: 'Note',
      rawContent: 'v1',
      lastSaved: { title: 'Note', rawContent: 'v1' },
      hasPendingLocalDraft: false,
      isOnline: true,
    });
    state = documentSyncReducer(state, {
      type: 'EDIT_CONTENT',
      rawContent: 'v2',
      isOnline: true,
    });
    state = documentSyncReducer(state, { type: 'SAVE_STARTED', revision: state.revision });
    state = documentSyncReducer(state, {
      type: 'SAVE_FAILED',
      revision: state.revision,
      message: 'Network error',
      isOnline: true,
    });

    assert.equal(state.status, 'error');
    assert.equal(shouldScheduleAutosave(state), false);
    assert.equal(state.errorMessage, 'Network error');
  });

  it('transitions offline_dirty -> dirty when connectivity returns', () => {
    let state = documentSyncReducer(createInitialDocumentSyncState('doc-1'), {
      type: 'HYDRATE',
      docId: 'doc-1',
      title: 'Note',
      rawContent: 'v1',
      lastSaved: { title: 'Note', rawContent: 'v1' },
      hasPendingLocalDraft: false,
      isOnline: false,
    });
    state = documentSyncReducer(state, {
      type: 'EDIT_CONTENT',
      rawContent: 'v2',
      isOnline: false,
    });
    assert.equal(state.status, 'offline_dirty');
    assert.equal(shouldScheduleAutosave(state), false);

    state = documentSyncReducer(state, {
      type: 'CONNECTIVITY_CHANGED',
      isOnline: true,
    });
    assert.equal(state.status, 'dirty');
    assert.equal(shouldScheduleAutosave(state), true);
  });
});

describe('shareModalReducer', () => {
  const sampleShare = {
    documentId: 'doc-1',
    shareToken: 'abcdefghijklmnopqrstuvwxyz123456',
    isActive: true,
    allowDownload: false,
    allowDownloadPdf: false,
    expiresAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('prevents rotate confirmation while private and manages shared substate cleanly', () => {
    let state = createInitialShareModalState();
    assert.equal(state.status, 'loading');

    state = shareModalReducer(state, { type: 'LOAD_SUCCESS', shareInfo: null });
    assert.equal(state.status, 'private');

    // Requesting rotate while private is a no-op
    state = shareModalReducer(state, { type: 'REQUEST_ROTATE_CONFIRM' });
    assert.equal(state.status, 'private');

    state = shareModalReducer(state, { type: 'MUTATION_START' });
    assert.equal(state.status, 'private');
    if (state.status === 'private') {
      assert.equal(state.isMutating, true);
    }

    state = shareModalReducer(state, { type: 'SHARE_ENABLED', shareInfo: sampleShare });
    assert.equal(state.status, 'shared');

    state = shareModalReducer(state, { type: 'REQUEST_ROTATE_CONFIRM' });
    assert.equal(state.status, 'shared');
    if (state.status === 'shared') {
      assert.equal(state.substate, 'confirming_rotate');
    }

    state = shareModalReducer(state, { type: 'SHARE_REVOKED' });
    assert.equal(state.status, 'private');
  });

  it('tracks allowDownload and allowDownloadPdf independently and rolls back on failure', () => {
    let state = createInitialShareModalState();
    state = shareModalReducer(state, {
      type: 'LOAD_SUCCESS',
      shareInfo: { ...sampleShare, allowDownload: true, allowDownloadPdf: false },
    });
    assert.equal(state.status, 'shared');
    assert.equal(state.allowDownload, true);
    assert.equal(state.allowDownloadPdf, false);

    // Optimistic PDF toggle followed by mutation failure reverts to server truth
    state = shareModalReducer(state, {
      type: 'SET_ALLOW_DOWNLOAD_PDF',
      allowDownloadPdf: true,
    });
    assert.equal(state.allowDownloadPdf, true);

    state = shareModalReducer(state, { type: 'MUTATION_START' });
    state = shareModalReducer(state, { type: 'MUTATION_FAILURE' });
    assert.equal(state.status, 'shared');
    assert.equal(state.allowDownloadPdf, false);
    assert.equal(state.allowDownload, true);

    // Successful update persists new PDF permission
    state = shareModalReducer(state, {
      type: 'SHARE_UPDATED',
      shareInfo: { ...sampleShare, allowDownload: true, allowDownloadPdf: true },
    });
    assert.equal(state.allowDownload, true);
    assert.equal(state.allowDownloadPdf, true);
  });
});

describe('sidebarInteractionReducer', () => {
  it('enforces mutual exclusion across rename, delete, create, move, and drag', () => {
    let state = INITIAL_SIDEBAR_INTERACTION_STATE;

    state = sidebarInteractionReducer(state, {
      type: 'START_RENAME_DOC',
      docId: 'd1',
      currentTitle: 'Old',
    });
    assert.equal(state.kind, 'renaming_doc');

    // Starting delete on another folder automatically cancels doc rename
    state = sidebarInteractionReducer(state, {
      type: 'START_DELETE_FOLDER',
      folderId: 'f1',
    });
    assert.equal(state.kind, 'confirming_delete_folder');

    // Starting drag cancels delete confirmation
    state = sidebarInteractionReducer(state, {
      type: 'DRAG_START',
      item: { type: 'doc', id: 'd1', currentFolderId: null },
    });
    assert.equal(state.kind, 'dragging');

    state = sidebarInteractionReducer(state, { type: 'DRAG_OVER', target: 'f1' });
    if (state.kind === 'dragging') {
      assert.equal(state.overTarget, 'f1');
    }

    state = sidebarInteractionReducer(state, { type: 'DRAG_END' });
    assert.equal(state.kind, 'idle');
  });
});

describe('authFormReducer', () => {
  it('ignores mode switch while submitting and clears error on mode switch', () => {
    let state = INITIAL_AUTH_FORM_STATE;
    state = authFormReducer(state, { type: 'SUBMIT_START' });
    state = authFormReducer(state, { type: 'SWITCH_MODE', mode: 'signup' });
    assert.equal(state.mode, 'signin');

    state = authFormReducer(state, { type: 'SUBMIT_ERROR', message: 'Bad credentials' });
    assert.equal(state.submission.status, 'error');

    state = authFormReducer(state, { type: 'SWITCH_MODE', mode: 'signup' });
    assert.equal(state.mode, 'signup');
    assert.equal(state.submission.status, 'idle');
  });
});

describe('mermaidRenderReducer, folderCreationReducer, clipboardReducer', () => {
  it('distinguishes empty from rendering in mermaidRenderReducer', () => {
    let state = INITIAL_MERMAID_RENDER_STATE;
    assert.equal(state.status, 'empty');

    state = mermaidRenderReducer(state, { type: 'RENDER_START' });
    assert.equal(state.status, 'rendering');

    state = mermaidRenderReducer(state, { type: 'RENDER_SUCCESS', svg: '<svg />' });
    assert.equal(state.status, 'rendered');

    state = mermaidRenderReducer(state, { type: 'RESET_EMPTY' });
    assert.equal(state.status, 'empty');
  });

  it('prevents double submission in folderCreationReducer', () => {
    let state = folderCreationReducer(INITIAL_FOLDER_CREATION_STATE, { type: 'OPEN' });
    state = folderCreationReducer(state, { type: 'CHANGE_NAME', name: 'Work' });
    state = folderCreationReducer(state, { type: 'SUBMIT_START' });
    assert.equal(state.status, 'submitting');

    // Toggle/cancel ignored while submitting
    state = folderCreationReducer(state, { type: 'CANCEL' });
    assert.equal(state.status, 'submitting');

    state = folderCreationReducer(state, { type: 'SUBMIT_SUCCESS' });
    assert.equal(state.status, 'closed');
  });

  it('transitions clipboardReducer cleanly', () => {
    let state = clipboardReducer(INITIAL_CLIPBOARD_STATE, { type: 'COPY_SUCCESS' });
    assert.equal(state.status, 'copied');
    state = clipboardReducer(state, { type: 'RESET' });
    assert.equal(state.status, 'idle');
  });

  it('increments cycle on repeated confirm and resets cleanly in actionFeedbackReducer', () => {
    let state = INITIAL_ACTION_FEEDBACK_STATE;
    assert.equal(state.status, 'idle');
    assert.equal(state.cycle, 0);

    // Resetting while already idle is a no-op returning same reference
    assert.strictEqual(actionFeedbackReducer(state, { type: 'RESET' }), state);

    state = actionFeedbackReducer(state, { type: 'CONFIRM' });
    assert.equal(state.status, 'confirmed');
    assert.equal(state.cycle, 1);

    // Re-confirming increments cycle so animated checkmarks can replay cleanly
    state = actionFeedbackReducer(state, { type: 'CONFIRM' });
    assert.equal(state.status, 'confirmed');
    assert.equal(state.cycle, 2);

    state = actionFeedbackReducer(state, { type: 'RESET' });
    assert.equal(state.status, 'idle');
    assert.equal(state.cycle, 2);
  });

  it('manages inline zoom bounds, expanded lightbox pan/zoom, and impossible-state guards in mermaidViewerReducer', () => {
    let state = INITIAL_MERMAID_VIEWER_STATE;
    assert.equal(state.mode, 'inline');
    assert.equal(state.scale, 1);

    // Panning while inline is ignored (impossible state guard)
    assert.strictEqual(
      mermaidViewerReducer(state, { type: 'PAN_START', clientX: 10, clientY: 20 }),
      state,
    );

    // Inline zoom clamps cleanly between INLINE_MIN_ZOOM and INLINE_MAX_ZOOM
    state = mermaidViewerReducer(state, { type: 'ZOOM_BY', delta: 5 });
    assert.equal(state.scale, INLINE_MAX_ZOOM);
    state = mermaidViewerReducer(state, { type: 'ZOOM_BY', delta: -10 });
    assert.equal(state.scale, INLINE_MIN_ZOOM);

    // Expand resets to 100% centered and supports wider zoom + drag-to-pan
    state = mermaidViewerReducer(state, { type: 'OPEN_EXPANDED' });
    assert.equal(state.mode, 'expanded');
    assert.equal(state.scale, 1);
    if (state.mode === 'expanded') {
      assert.equal(state.panX, 0);
      assert.equal(state.panY, 0);
      assert.equal(state.interaction.kind, 'idle');
    }

    state = mermaidViewerReducer(state, { type: 'ZOOM_BY', delta: 10 });
    assert.equal(state.scale, EXPANDED_MAX_ZOOM);
    state = mermaidViewerReducer(state, { type: 'ZOOM_BY', delta: -10 });
    assert.equal(state.scale, EXPANDED_MIN_ZOOM);

    state = mermaidViewerReducer(state, { type: 'PAN_START', clientX: 100, clientY: 50 });
    state = mermaidViewerReducer(state, { type: 'PAN_MOVE', clientX: 145, clientY: 80 });
    if (state.mode === 'expanded') {
      assert.equal(state.panX, 45);
      assert.equal(state.panY, 30);
      assert.equal(state.interaction.kind, 'panning');
    }

    state = mermaidViewerReducer(state, { type: 'PAN_END' });
    if (state.mode === 'expanded') {
      assert.equal(state.interaction.kind, 'idle');
    }

    // Reset restores scale=1 and pan=(0,0) while staying expanded
    state = mermaidViewerReducer(state, { type: 'RESET_VIEW' });
    assert.equal(state.mode, 'expanded');
    if (state.mode === 'expanded') {
      assert.equal(state.scale, 1);
      assert.equal(state.panX, 0);
      assert.equal(state.panY, 0);
    }

    // Close returns cleanly to inline 100%
    state = mermaidViewerReducer(state, { type: 'CLOSE_EXPANDED' });
    assert.equal(state.mode, 'inline');
    assert.equal(state.scale, 1);
  });
});

describe('helpModalReducer', () => {
  it('opens, switches categories, filters via search, remembers last category on close, and guards closed actions', () => {
    let state = INITIAL_HELP_MODAL_STATE;
    assert.equal(state.status, 'closed');

    // Closed-state guards ignore category/search mutations
    assert.deepEqual(
      helpModalReducer(state, { type: 'SELECT_CATEGORY', category: 'math' }),
      state,
    );
    assert.deepEqual(
      helpModalReducer(state, { type: 'SET_SEARCH_QUERY', query: 'mermaid' }),
      state,
    );
    assert.deepEqual(helpModalReducer(state, { type: 'CLEAR_SEARCH' }), state);

    // Open defaults to quotations
    state = helpModalReducer(state, { type: 'OPEN' });
    assert.equal(state.status, 'open');
    if (state.status === 'open') {
      assert.equal(state.activeCategory, 'quotations');
      assert.equal(state.searchQuery, '');
    }

    // Switch category & search
    state = helpModalReducer(state, { type: 'SELECT_CATEGORY', category: 'diagrams' });
    state = helpModalReducer(state, { type: 'SET_SEARCH_QUERY', query: 'sequence' });
    if (state.status === 'open') {
      assert.equal(state.activeCategory, 'diagrams');
      assert.equal(state.searchQuery, 'sequence');
    }

    // Selecting another category clears search
    state = helpModalReducer(state, { type: 'SELECT_CATEGORY', category: 'math' });
    if (state.status === 'open') {
      assert.equal(state.activeCategory, 'math');
      assert.equal(state.searchQuery, '');
    }

    // Close remembers last category; toggle re-opens on that category
    state = helpModalReducer(state, { type: 'CLOSE' });
    assert.equal(state.status, 'closed');
    if (state.status === 'closed') {
      assert.equal(state.lastCategory, 'math');
    }

    state = helpModalReducer(state, { type: 'TOGGLE' });
    assert.equal(state.status, 'open');
    if (state.status === 'open') {
      assert.equal(state.activeCategory, 'math');
    }

    // Toggle while open closes again
    state = helpModalReducer(state, { type: 'TOGGLE' });
    assert.equal(state.status, 'closed');
  });
});

describe('tableFilterReducer & matchesColumnFilters', () => {
  it('guards column edits while closed, supports per-column filtering, reset, and column count pruning', () => {
    let state = INITIAL_TABLE_FILTER_STATE;
    assert.equal(state.status, 'closed');
    assert.equal(hasActiveFilters(state.filters), false);

    // Closed-state guard ignores SET_COLUMN_FILTER
    assert.strictEqual(
      tableFilterReducer(state, { type: 'SET_COLUMN_FILTER', columnIndex: 0, query: 'abc' }),
      state,
    );

    // Open and set column filters
    state = tableFilterReducer(state, { type: 'TOGGLE' });
    assert.equal(state.status, 'open');

    // Negative / non-integer column index ignored
    assert.strictEqual(
      tableFilterReducer(state, { type: 'SET_COLUMN_FILTER', columnIndex: -1, query: 'x' }),
      state,
    );

    state = tableFilterReducer(state, { type: 'SET_COLUMN_FILTER', columnIndex: 0, query: 'React' });
    state = tableFilterReducer(state, { type: 'SET_COLUMN_FILTER', columnIndex: 2, query: 'active' });
    assert.equal(getActiveFilterCount(state.filters), 2);
    assert.equal(hasActiveFilters(state.filters), true);

    // Closing preserves active filters so user keeps filtered view
    state = tableFilterReducer(state, { type: 'CLOSE' });
    assert.equal(state.status, 'closed');
    assert.equal(getActiveFilterCount(state.filters), 2);

    // Pruning when table shrinks to 2 columns drops columnIndex 2
    state = tableFilterReducer(state, { type: 'SYNC_COLUMN_COUNT', columnCount: 2 });
    assert.equal(getActiveFilterCount(state.filters), 1);
    assert.deepEqual(state.filters, { 0: 'React' });

    // Re-open, clear single column, then reset all
    state = tableFilterReducer(state, { type: 'OPEN' });
    state = tableFilterReducer(state, { type: 'SET_COLUMN_FILTER', columnIndex: 1, query: 'UI' });
    state = tableFilterReducer(state, { type: 'CLEAR_COLUMN_FILTER', columnIndex: 0 });
    assert.deepEqual(state.filters, { 1: 'UI' });

    state = tableFilterReducer(state, { type: 'RESET_ALL' });
    assert.equal(state.status, 'open');
    assert.deepEqual(state.filters, {});
    assert.equal(hasActiveFilters(state.filters), false);
  });

  it('matches rows using case-insensitive substring AND across active columns', () => {
    const aliceRow = ['Alice', 'Engineering', 'Active'];
    const bobRow = ['Bob', 'Design', 'Paused'];
    const aliciaRow = ['Alicia', 'Design', 'Active'];

    assert.equal(matchesColumnFilters(aliceRow, {}), true);
    assert.equal(matchesColumnFilters(aliceRow, { 0: '  ali ' }), true);
    assert.equal(matchesColumnFilters(bobRow, { 0: 'ali' }), false);

    // Multiple columns combine with AND
    const multi = { 0: 'ali', 1: 'design', 2: 'active' };
    assert.equal(matchesColumnFilters(aliceRow, multi), false);
    assert.equal(matchesColumnFilters(aliciaRow, multi), true);

    // Missing cell treated as empty string
    assert.equal(matchesColumnFilters(['OnlyOne'], { 2: 'foo' }), false);
    assert.equal(matchesColumnFilters(['OnlyOne'], { 2: '   ' }), true);
  });
});

describe('ApiTokensModal FSM', () => {
  it('handles open, load, create, scope guard, and revoke transitions cleanly', () => {
    let state = createInitialApiTokensModalState();
    assert.equal(state.status, 'closed');

    state = apiTokensModalReducer(state, { type: 'OPEN' });
    assert.equal(state.status, 'loading');

    state = apiTokensModalReducer(state, { type: 'LOAD_SUCCESS', tokens: [] });
    assert.equal(state.status, 'ready');
    assert.deepEqual(state.createForm.scopes, ['docs:read', 'docs:write']);

    // Cannot uncheck the very last remaining scope
    state = apiTokensModalReducer(state, {
      type: 'TOGGLE_SCOPE',
      scope: 'docs:write',
    });
    assert.equal(state.status, 'ready');
    assert.deepEqual(state.createForm.scopes, ['docs:read']);
    state = apiTokensModalReducer(state, {
      type: 'TOGGLE_SCOPE',
      scope: 'docs:read',
    });
    assert.equal(state.status, 'ready');
    assert.deepEqual(state.createForm.scopes, ['docs:read']);

    // Create token flow
    state = apiTokensModalReducer(state, { type: 'SET_NAME', name: 'Antigravity' });
    state = apiTokensModalReducer(state, { type: 'CREATE_START' });
    assert.equal(state.status, 'ready');
    assert.equal(state.isCreating, true);

    const createdToken = {
      token: {
        id: 'tok-1',
        name: 'Antigravity',
        tokenPrefix: 'dmd_abcdef12',
        scopes: ['docs:read', 'docs:write'] as const,
        expiresAt: null,
        lastUsedAt: null,
        revokedAt: null,
        createdAt: '2026-06-01T12:00:00.000Z',
      },
      plaintextToken: 'dmd_abcdef1234567890abcdef1234567890',
    };
    state = apiTokensModalReducer(state, {
      type: 'CREATE_SUCCESS',
      created: createdToken,
    });
    assert.equal(state.status, 'ready');
    assert.equal(state.isCreating, false);
    assert.equal(state.tokens.length, 1);
    assert.equal(state.newlyCreatedToken?.plaintextToken, createdToken.plaintextToken);

    // Revoking the newly created token also clears the plaintext reveal banner
    state = apiTokensModalReducer(state, { type: 'REVOKE_START', tokenId: 'tok-1' });
    state = apiTokensModalReducer(state, {
      type: 'REVOKE_SUCCESS',
      tokenId: 'tok-1',
      revokedAt: '2026-06-01T12:05:00.000Z',
    });
    assert.equal(state.status, 'ready');
    assert.equal(state.newlyCreatedToken, null);
    assert.equal(state.tokens[0]?.revokedAt, '2026-06-01T12:05:00.000Z');
  });
});
