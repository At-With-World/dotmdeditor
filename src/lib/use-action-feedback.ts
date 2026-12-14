import { useCallback, useEffect, useReducer, useRef } from 'react';
import {
  actionFeedbackReducer,
  INITIAL_ACTION_FEEDBACK_STATE,
} from '../domain/state-machines/action-feedback.machine';

export function useActionFeedback(durationMs = 1600): {
  readonly isConfirmed: boolean;
  readonly cycle: number;
  readonly confirm: () => void;
  readonly reset: () => void;
} {
  const [state, dispatch] = useReducer(
    actionFeedbackReducer,
    INITIAL_ACTION_FEEDBACK_STATE,
  );
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearTimer();
    dispatch({ type: 'RESET' });
  }, [clearTimer]);

  const confirm = useCallback(() => {
    clearTimer();
    dispatch({ type: 'CONFIRM' });
    if (typeof window !== 'undefined') {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        dispatch({ type: 'RESET' });
      }, durationMs);
    }
  }, [clearTimer, durationMs]);

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  return {
    isConfirmed: state.status === 'confirmed',
    cycle: state.cycle,
    confirm,
    reset,
  };
}
