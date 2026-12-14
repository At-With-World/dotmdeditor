/**
 * Explicit Finite State Machine for Clipboard Copy feedback.
 */

export type ClipboardState =
  | { readonly status: 'idle' }
  | { readonly status: 'copied' }
  | { readonly status: 'failed' };

export type ClipboardEvent =
  | { readonly type: 'COPY_SUCCESS' }
  | { readonly type: 'COPY_FAILURE' }
  | { readonly type: 'RESET' };

export const INITIAL_CLIPBOARD_STATE: ClipboardState = { status: 'idle' };

export function clipboardReducer(
  _state: ClipboardState,
  event: ClipboardEvent,
): ClipboardState {
  switch (event.type) {
    case 'COPY_SUCCESS':
      return { status: 'copied' };
    case 'COPY_FAILURE':
      return { status: 'failed' };
    case 'RESET':
      return { status: 'idle' };
  }
}
