import { useCallback, useEffect, useReducer, useRef } from 'react';
import {
  clipboardReducer,
  INITIAL_CLIPBOARD_STATE,
  type ClipboardState,
} from '../domain/state-machines/clipboard.machine';

export function useClipboardCopy(resetDelayMs = 2000): {
  readonly status: ClipboardState['status'];
  readonly copied: boolean;
  readonly copy: (text: string) => Promise<boolean>;
  readonly reset: () => void;
} {
  const [state, dispatch] = useReducer(clipboardReducer, INITIAL_CLIPBOARD_STATE);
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

  const copy = useCallback(
    async (text: string): Promise<boolean> => {
      if (typeof window === 'undefined' || !text) return false;
      clearTimer();
      try {
        await window.navigator.clipboard.writeText(text);
        dispatch({ type: 'COPY_SUCCESS' });
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          dispatch({ type: 'RESET' });
        }, resetDelayMs);
        return true;
      } catch {
        dispatch({ type: 'COPY_FAILURE' });
        return false;
      }
    },
    [clearTimer, resetDelayMs],
  );

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  return {
    status: state.status,
    copied: state.status === 'copied',
    copy,
    reset,
  };
}
