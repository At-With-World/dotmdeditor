import { useCallback, useEffect, useRef, useState } from 'react';
import type { ThemeMode } from '../domain/entities/ui';
import {
  loadStoredTheme,
  persistTheme,
} from '../infrastructure/browser/preferences.storage';

export function useTheme(): {
  readonly theme: ThemeMode;
  readonly toggleTheme: () => void;
} {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const initial = loadStoredTheme();
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');

    return () => {
      if (transitionTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      persistTheme(next);
      if (typeof document !== 'undefined') {
        const root = document.documentElement;
        root.classList.add('theme-transitioning');
        root.classList.toggle('dark', next === 'dark');

        if (transitionTimerRef.current !== null) {
          window.clearTimeout(transitionTimerRef.current);
        }
        transitionTimerRef.current = window.setTimeout(() => {
          root.classList.remove('theme-transitioning');
          transitionTimerRef.current = null;
        }, 220);
      }
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
