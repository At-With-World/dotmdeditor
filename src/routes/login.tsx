import React, { useReducer, useState } from 'react';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { AlertCircle, Check, Feather, Loader2 } from 'lucide-react';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import {
  authFormReducer,
  INITIAL_AUTH_FORM_STATE,
} from '../domain/state-machines/auth-form.machine';
import { signIn, signUp } from '../lib/auth-client';
import { useTheme } from '../lib/use-theme';
import { getSessionFn } from '../server/document.functions';

export const Route = createFileRoute('/login')({
  beforeLoad: async () => {
    const session = await getSessionFn();
    if (session) {
      throw redirect({ to: '/editor' });
    }
  },
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [authState, dispatch] = useReducer(authFormReducer, INITIAL_AUTH_FORM_STATE);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const { mode, submission } = authState;
  const isSubmitting = submission.status === 'submitting';
  const errorMessage = submission.status === 'error' ? submission.message : null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    dispatch({ type: 'SUBMIT_START' });

    try {
      if (mode === 'signup') {
        const result = await signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        if (result.error) {
          dispatch({
            type: 'SUBMIT_ERROR',
            message:
              result.error.message ?? 'Could not create your account. Try again.',
          });
          return;
        }
      } else {
        const result = await signIn.email({
          email: email.trim(),
          password,
        });
        if (result.error) {
          dispatch({
            type: 'SUBMIT_ERROR',
            message:
              result.error.message ?? 'Incorrect email or password.',
          });
          return;
        }
      }

      dispatch({ type: 'SUBMIT_SUCCESS' });
      await navigate({ to: '/editor' });
    } catch (err: unknown) {
      dispatch({
        type: 'SUBMIT_ERROR',
        message:
          err instanceof Error ? err.message : 'Something went wrong. Try again.',
      });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas-light dark:bg-canvas-dark text-text-primary-light dark:text-text-primary-dark">
      <header className="h-14 px-4 sm:px-8 flex items-center justify-between border-b border-border-light dark:border-border-dark">
        <div className="flex items-center gap-2">
          <Feather
            className="w-4 h-4 text-brand-500 dark:text-accent-soft"
            strokeWidth={1.5}
          />
          <span className="font-medium text-base tracking-tight">dotmdeditor</span>
        </div>

        <ThemeToggleButton theme={theme} onToggle={toggleTheme} size="md" />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          {/* Left column: Plain value statement & realistic document preview */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-3 max-w-lg">
              <h1 className="font-serif text-4xl sm:text-5xl font-medium tracking-[-0.02em] leading-[1.08] text-text-primary-light dark:text-text-primary-dark">
                Your Markdown notes, saved offline and ready to share
              </h1>
              <p className="text-base text-text-secondary-light dark:text-text-secondary-dark leading-relaxed">
                Write with live preview, organize notes in nested folders, or import
                existing .md and .zip files. Every edit saves as you type and syncs
                when you reconnect.
              </p>
            </div>

            {/* Product preview moment */}
            <div
              aria-hidden="true"
              className="hidden sm:block rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark overflow-hidden shadow-[0_8px_24px_rgba(28,25,22,0.06)] dark:shadow-none"
            >
              <div className="h-10 px-4 border-b border-border-light dark:border-border-dark flex items-center justify-between text-xs text-text-muted-light dark:text-text-muted-dark">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-brand-500 dark:bg-accent-soft" />
                  <span className="text-text-primary-light dark:text-text-primary-dark font-medium">
                    Autumn reading list
                  </span>
                </div>
                <span className="tabular-nums">Saved</span>
              </div>

              <div className="p-6 space-y-4">
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-text-muted-light dark:text-text-muted-dark pb-3 border-b border-border-light dark:border-border-dark">
                  <span>Updated today</span>
                  <span>248 words</span>
                  <span>1 min read</span>
                </div>

                <div className="space-y-3">
                  <p className="font-serif text-xl font-medium text-text-primary-light dark:text-text-primary-dark">
                    Notes from this week
                  </p>
                  <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark leading-relaxed">
                    Keep chapters short and focus on one clear idea per section. Revisit the
                    opening paragraph after finishing the closing notes so the tone stays even.
                  </p>
                  <ul className="space-y-2 pt-1 text-sm text-text-primary-light dark:text-text-primary-dark">
                    <li className="flex items-center gap-2.5">
                      <span className="w-4 h-4 rounded bg-brand-500/15 text-brand-500 dark:text-accent-soft inline-flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" strokeWidth={2} />
                      </span>
                      <span className="text-text-secondary-light dark:text-text-secondary-dark line-through">
                        Gather quotes from chapter three
                      </span>
                    </li>
                    <li className="flex items-center gap-2.5">
                      <span className="w-4 h-4 rounded border border-border-light dark:border-border-dark shrink-0" />
                      <span>Draft summary for Friday discussion</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          </div>

          {/* Right column: Focused sign-in / sign-up card */}
          <div className="lg:col-span-5 w-full max-w-md mx-auto lg:mx-0">
            <div className="rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-6 sm:p-8 shadow-[0_8px_24px_rgba(28,25,22,0.05)] dark:shadow-none space-y-6">
              <div className="space-y-1">
                <h2 className="text-xl font-medium text-text-primary-light dark:text-text-primary-dark">
                  {mode === 'signin' ? 'Sign in' : 'Create an account'}
                </h2>
                <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
                  {mode === 'signin'
                    ? 'Open your saved notes and keep writing.'
                    : 'Start a private space for your notes and drafts.'}
                </p>
              </div>

              <div className="relative grid grid-cols-2 p-1 rounded-xl bg-surface-muted-light dark:bg-canvas-dark">
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-surface-light dark:bg-surface-muted-dark shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-none transition-transform duration-200 ease-[var(--ease-calm)] ${
                    mode === 'signup' ? 'translate-x-full' : 'translate-x-0'
                  }`}
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => dispatch({ type: 'SWITCH_MODE', mode: 'signin' })}
                  className={`relative z-10 h-8 text-xs font-medium rounded-lg transition-colors duration-150 cursor-pointer disabled:opacity-50 ${
                    mode === 'signin'
                      ? 'text-text-primary-light dark:text-text-primary-dark'
                      : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => dispatch({ type: 'SWITCH_MODE', mode: 'signup' })}
                  className={`relative z-10 h-8 text-xs font-medium rounded-lg transition-colors duration-150 cursor-pointer disabled:opacity-50 ${
                    mode === 'signup'
                      ? 'text-text-primary-light dark:text-text-primary-dark'
                      : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                  }`}
                >
                  Create account
                </button>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3 rounded-lg border border-error/30 bg-red-50/80 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs leading-relaxed micro-shake"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span>{errorMessage}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {mode === 'signup' && (
                  <div className="space-y-1.5 micro-slide-down">
                    <label
                      htmlFor="name"
                      className="block text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark"
                    >
                      Name
                    </label>
                    <input
                      id="name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="w-full h-10 px-3 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light dark:placeholder:text-text-muted-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 transition-colors duration-150"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="email"
                    className="block text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark"
                  >
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full h-10 px-3 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light dark:placeholder:text-text-muted-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 transition-colors duration-150"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="password"
                    className="block text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark"
                  >
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="w-full h-10 px-3 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark text-text-primary-light dark:text-text-primary-dark placeholder:text-text-muted-light dark:placeholder:text-text-muted-dark focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500 transition-colors duration-150"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 px-4 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting && (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                  )}
                  <span>
                    {isSubmitting
                      ? mode === 'signin'
                        ? 'Signing in...'
                        : 'Creating account...'
                      : mode === 'signin'
                        ? 'Sign in'
                        : 'Create account'}
                  </span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
