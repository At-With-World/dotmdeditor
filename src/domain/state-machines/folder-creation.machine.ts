/**
 * Explicit Finite State Machine for inline folder creation form (Dashboard).
 * Prevents duplicate submissions and keeps input value bound to the `open` / `submitting` states.
 */

export type FolderCreationState =
  | { readonly status: 'closed' }
  | { readonly status: 'open'; readonly name: string }
  | { readonly status: 'submitting'; readonly name: string };

export type FolderCreationEvent =
  | { readonly type: 'TOGGLE' }
  | { readonly type: 'OPEN' }
  | { readonly type: 'CANCEL' }
  | { readonly type: 'CHANGE_NAME'; readonly name: string }
  | { readonly type: 'SUBMIT_START' }
  | { readonly type: 'SUBMIT_SUCCESS' }
  | { readonly type: 'SUBMIT_FAILURE' };

export const INITIAL_FOLDER_CREATION_STATE: FolderCreationState = { status: 'closed' };

export function folderCreationReducer(
  state: FolderCreationState,
  event: FolderCreationEvent,
): FolderCreationState {
  switch (event.type) {
    case 'TOGGLE':
      if (state.status === 'submitting') return state;
      return state.status === 'closed'
        ? { status: 'open', name: '' }
        : { status: 'closed' };

    case 'OPEN':
      if (state.status === 'submitting') return state;
      return { status: 'open', name: '' };

    case 'CANCEL':
      if (state.status === 'submitting') return state;
      return { status: 'closed' };

    case 'CHANGE_NAME':
      return state.status === 'open'
        ? { status: 'open', name: event.name }
        : state;

    case 'SUBMIT_START':
      if (state.status !== 'open' || !state.name.trim()) return state;
      return { status: 'submitting', name: state.name };

    case 'SUBMIT_SUCCESS':
      return { status: 'closed' };

    case 'SUBMIT_FAILURE':
      return state.status === 'submitting'
        ? { status: 'open', name: state.name }
        : state;
  }
}
