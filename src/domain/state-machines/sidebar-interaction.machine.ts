/**
 * Explicit Finite State Machine for all mutually-exclusive interactions in the Document Sidebar.
 *
 * Replaces 11 interacting `useState` hooks (`editingDocId`, `editingDocTitle`, `confirmDeleteDocId`,
 * `editingFolderId`, `editingFolderName`, `confirmDeleteFolderId`, `creatingFolderParentId`,
 * `newFolderName`, `dragItem`, `dragOverTarget`, `moveModal`) and removes the `string | null | undefined`
 * tri-state sentinel.
 *
 * Invariant: At most ONE inline edit, delete confirmation, folder creation, move dialog,
 * or drag-and-drop operation can be active at any instant.
 */

export type SidebarDragItem =
  | { readonly type: 'doc'; readonly id: string; readonly currentFolderId: string | null }
  | { readonly type: 'folder'; readonly id: string; readonly currentParentId: string | null };

export type SidebarMoveTarget =
  | {
      readonly type: 'doc';
      readonly id: string;
      readonly label: string;
      readonly currentFolderId: string | null;
    }
  | {
      readonly type: 'folder';
      readonly id: string;
      readonly label: string;
      readonly currentParentId: string | null;
    };

export type SidebarInteractionState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'creating_folder'; readonly parentId: string | null; readonly name: string }
  | { readonly kind: 'renaming_doc'; readonly docId: string; readonly title: string }
  | { readonly kind: 'confirming_delete_doc'; readonly docId: string }
  | { readonly kind: 'renaming_folder'; readonly folderId: string; readonly name: string }
  | { readonly kind: 'confirming_delete_folder'; readonly folderId: string }
  | { readonly kind: 'moving'; readonly target: SidebarMoveTarget }
  | {
      readonly kind: 'dragging';
      readonly item: SidebarDragItem;
      readonly overTarget: string | 'root' | null;
    };

export type SidebarInteractionEvent =
  | { readonly type: 'CANCEL' }
  | { readonly type: 'START_CREATE_FOLDER'; readonly parentId: string | null }
  | { readonly type: 'UPDATE_NEW_FOLDER_NAME'; readonly name: string }
  | { readonly type: 'START_RENAME_DOC'; readonly docId: string; readonly currentTitle: string }
  | { readonly type: 'UPDATE_DOC_TITLE'; readonly title: string }
  | { readonly type: 'START_DELETE_DOC'; readonly docId: string }
  | { readonly type: 'START_RENAME_FOLDER'; readonly folderId: string; readonly currentName: string }
  | { readonly type: 'UPDATE_FOLDER_NAME'; readonly name: string }
  | { readonly type: 'START_DELETE_FOLDER'; readonly folderId: string }
  | { readonly type: 'OPEN_MOVE_MODAL'; readonly target: SidebarMoveTarget }
  | { readonly type: 'DRAG_START'; readonly item: SidebarDragItem }
  | { readonly type: 'DRAG_OVER'; readonly target: string | 'root' }
  | { readonly type: 'DRAG_LEAVE'; readonly target: string | 'root' }
  | { readonly type: 'DRAG_END' };

export const INITIAL_SIDEBAR_INTERACTION_STATE: SidebarInteractionState = { kind: 'idle' };

export function sidebarInteractionReducer(
  state: SidebarInteractionState,
  event: SidebarInteractionEvent,
): SidebarInteractionState {
  switch (event.type) {
    case 'CANCEL':
    case 'DRAG_END':
      return { kind: 'idle' };

    case 'START_CREATE_FOLDER':
      return { kind: 'creating_folder', parentId: event.parentId, name: '' };

    case 'UPDATE_NEW_FOLDER_NAME':
      return state.kind === 'creating_folder'
        ? { ...state, name: event.name }
        : state;

    case 'START_RENAME_DOC':
      return { kind: 'renaming_doc', docId: event.docId, title: event.currentTitle };

    case 'UPDATE_DOC_TITLE':
      return state.kind === 'renaming_doc'
        ? { ...state, title: event.title }
        : state;

    case 'START_DELETE_DOC':
      return { kind: 'confirming_delete_doc', docId: event.docId };

    case 'START_RENAME_FOLDER':
      return { kind: 'renaming_folder', folderId: event.folderId, name: event.currentName };

    case 'UPDATE_FOLDER_NAME':
      return state.kind === 'renaming_folder'
        ? { ...state, name: event.name }
        : state;

    case 'START_DELETE_FOLDER':
      return { kind: 'confirming_delete_folder', folderId: event.folderId };

    case 'OPEN_MOVE_MODAL':
      return { kind: 'moving', target: event.target };

    case 'DRAG_START':
      return { kind: 'dragging', item: event.item, overTarget: null };

    case 'DRAG_OVER':
      if (state.kind !== 'dragging') return state;
      if (state.overTarget === event.target) return state;
      return { ...state, overTarget: event.target };

    case 'DRAG_LEAVE':
      if (state.kind !== 'dragging') return state;
      if (state.overTarget !== event.target) return state;
      return { ...state, overTarget: null };
  }
}
