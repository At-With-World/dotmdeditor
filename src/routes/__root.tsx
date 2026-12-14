import React from 'react';
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router';
import { FileQuestion } from 'lucide-react';
import appCss from '../app.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'dotmdeditor | Markdown notes' },
      {
        name: 'description',
        content:
          'Write Markdown notes with live preview, nested folders, offline autosave, and read-only share links.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap',
      },
    ],
  }),
  component: RootDocument,
  notFoundComponent: NotFoundPage,
});

function RootDocument() {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen bg-canvas-light dark:bg-canvas-dark text-text-primary-light dark:text-text-primary-dark antialiased selection:bg-brand-500/20 selection:text-text-primary-light dark:selection:text-text-primary-dark">
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-canvas-light dark:bg-canvas-dark">
      <div className="max-w-sm w-full rounded-2xl border border-border-light dark:border-border-dark bg-surface-light dark:bg-surface-dark p-6 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-xl bg-surface-muted-light dark:bg-surface-muted-dark text-text-secondary-light dark:text-text-secondary-dark flex items-center justify-center">
          <FileQuestion className="w-5 h-5" strokeWidth={1.5} />
        </div>
        <div className="space-y-1">
          <h1 className="font-serif text-2xl font-medium text-text-primary-light dark:text-text-primary-dark">
            Page not found
          </h1>
          <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
            This page may have been moved or deleted.
          </p>
        </div>
        <Link
          to="/editor"
          className="inline-flex items-center justify-center h-10 px-5 rounded-lg text-sm font-medium bg-text-primary-light dark:bg-text-primary-dark text-canvas-light dark:text-canvas-dark hover:opacity-90 active:scale-[0.98] transition-[opacity,transform] duration-150"
        >
          Back to notes
        </Link>
      </div>
    </div>
  );
}
