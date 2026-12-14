import React, { useState } from 'react';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import {
  AlertCircle,
  Calculator,
  FileCode,
  FileCode2,
  Loader2,
  Moon,
  Network,
  Sun,
} from 'lucide-react';
import { signIn, signUp } from '../lib/auth-client';
import { getSessionFn } from '../server/document.functions';
import { useTheme } from '../lib/use-theme';

export const Route = createFileRoute('/login')({
  beforeLoad: async () => {
    const session = await getSessionFn();
    if (session) {
      throw redirect({ to: '/editor' });
    }
  },
  component: LoginPage,
});

type AuthMode = 'signin' | 'signup';

function LoginPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      if (mode === 'signup') {
        const result = await signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        if (result.error) {
          setErrorMessage(result.error.message ?? 'Registration failed. Please try again.');
          return;
        }
      } else {
        const result = await signIn.email({
          email: email.trim(),
          password,
        });
        if (result.error) {
          setErrorMessage(result.error.message ?? 'Invalid email or password.');
          return;
        }
      }

      await navigate({ to: '/editor' });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Authentication error occurred.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas-light dark:bg-canvas-dark text-text-primary-light dark:text-text-primary-dark">
      <header className="h-14 px-4 sm:px-6 flex items-center justify-between border-b border-border-light dark:border-border-dark">
        <div className="flex items-center gap-2">
          <div className="bg-brand-500 p-1.5 rounded-lg text-white">
            <FileCode className="w-5 h-5" />
          </div>
          <span className="font-bold tracking-tight text-base">dotmdeditor</span>
          <span className="text-xs px-2 py-0.5 rounded-md bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark hidden sm:inline">
            atwithworld.com
          </span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-lg hover:bg-surface-muted-light dark:hover:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark transition-colors cursor-pointer"
          aria-label="Toggle Theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center space-y-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {mode === 'signin' ? 'Sign in to your workspace' : 'Create your account'}
            </h1>
            <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
              Advanced Markdown editor synced securely to Cloudflare D1 at the edge.
            </p>
          </div>

          <div className="rounded-xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-6 shadow-sm space-y-5">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-surface-muted-light dark:bg-canvas-dark">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-canvas-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark shadow-xs'
                    : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMessage(null);
                }}
                className={`py-2 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-canvas-light dark:bg-surface-muted-dark text-text-primary-light dark:text-text-primary-dark shadow-xs'
                    : 'text-text-secondary-light dark:text-text-secondary-dark hover:text-text-primary-light dark:hover:text-text-primary-dark'
                }`}
              >
                Create Account
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-lg border border-error/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {mode === 'signup' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="name"
                    className="block text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark"
                  >
                    Full Name
                  </label>
                  <input
                    id="name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ada Lovelace"
                    className="w-full px-3 py-2 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark focus:outline-none focus:ring-2 focus:ring-brand-500/60"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="block text-xs font-medium text-text-secondary-light dark:text-text-secondary-dark"
                >
                  Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@atwithworld.com"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark focus:outline-none focus:ring-2 focus:ring-brand-500/60"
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
                  placeholder="Minimum 8 characters"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-canvas-light dark:bg-canvas-dark border border-border-light dark:border-border-dark focus:outline-none focus:ring-2 focus:ring-brand-500/60"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-lg text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white transition-colors flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {mode === 'signin' ? 'Sign In with Email' : 'Create Account'}
                </span>
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-text-secondary-light dark:text-text-secondary-dark">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark">
              <FileCode2 className="w-3.5 h-3.5 text-brand-500" />
              YAML Frontmatter
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark">
              <Network className="w-3.5 h-3.5 text-accent-blue dark:text-sky-400" />
              Mermaid Diagrams
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark">
              <Calculator className="w-3.5 h-3.5 text-success" />
              KaTeX Math
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
