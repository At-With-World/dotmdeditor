/**
 * Explicit Finite State Machine for transient in-place action confirmations
 * (e.g., "Saved", "Downloaded", or formatting button confirmation).
 *
 * Keeps direct-manipulation feedback anchored to the touched element
 * rather than spawning redundant corner toasts.
 */

export type ActionFeedbackState =
  | { readonly status: 'idle'; readonly cycle: number }
  | { readonly status: 'confirmed'; readonly cycle: number };

export type ActionFeedbackEvent =
  | { readonly type: 'CONFIRM' }
  | { readonly type: 'RESET' };

export const INITIAL_ACTION_FEEDBACK_STATE: ActionFeedbackState = {
  status: 'idle',
  cycle: 0,
};

export function actionFeedbackReducer(
  state: ActionFeedbackState,
  event: ActionFeedbackEvent,
): ActionFeedbackState {
  switch (event.type) {
    case 'CONFIRM':
      return { status: 'confirmed', cycle: state.cycle + 1 };

    case 'RESET':
      if (state.status === 'idle') return state;
      return { status: 'idle', cycle: state.cycle };
  }
}
