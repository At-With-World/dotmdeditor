/**
 * Explicit Finite State Machine for Authentication (Sign In / Sign Up) Form.
 */

export type AuthMode = 'signin' | 'signup';

export type AuthSubmissionState =
  | { readonly status: 'idle' }
  | { readonly status: 'submitting' }
  | { readonly status: 'error'; readonly message: string };

export interface AuthFormState {
  readonly mode: AuthMode;
  readonly submission: AuthSubmissionState;
}

export type AuthFormEvent =
  | { readonly type: 'SWITCH_MODE'; readonly mode: AuthMode }
  | { readonly type: 'SUBMIT_START' }
  | { readonly type: 'SUBMIT_SUCCESS' }
  | { readonly type: 'SUBMIT_ERROR'; readonly message: string }
  | { readonly type: 'CLEAR_ERROR' };

export const INITIAL_AUTH_FORM_STATE: AuthFormState = {
  mode: 'signin',
  submission: { status: 'idle' },
};

export function authFormReducer(
  state: AuthFormState,
  event: AuthFormEvent,
): AuthFormState {
  switch (event.type) {
    case 'SWITCH_MODE':
      if (state.submission.status === 'submitting') {
        return state;
      }
      return {
        mode: event.mode,
        submission: { status: 'idle' },
      };

    case 'SUBMIT_START':
      if (state.submission.status === 'submitting') {
        return state;
      }
      return {
        ...state,
        submission: { status: 'submitting' },
      };

    case 'SUBMIT_SUCCESS':
      return {
        ...state,
        submission: { status: 'idle' },
      };

    case 'SUBMIT_ERROR':
      return {
        ...state,
        submission: { status: 'error', message: event.message },
      };

    case 'CLEAR_ERROR':
      return state.submission.status === 'error'
        ? { ...state, submission: { status: 'idle' } }
        : state;
  }
}
