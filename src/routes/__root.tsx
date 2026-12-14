import React from 'react';
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router';
import { AlertCircle } from 'lucide-react';
import appCss from '../app.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'dotmdeditor — Advanced Edge Markdown Editor' },
      {
        name: 'description',
        content:
          'Edge-powered Markdown editor with YAML Frontmatter, Mermaid diagrams, KaTeX math, and Cloudflare D1 cloud sync.',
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
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap',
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
      <body className="min-h-screen bg-canvas-light dark:bg-canvas-dark text-text-primary-light dark:text-text-primary-dark antialiased selection:bg-brand-500 selection:text-white">
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-canvas-light dark:bg-canvas-dark">
      <div className="max-w-md w-full rounded-xl border border-error/40 bg-red-50/70 dark:bg-red-950/30 p-6 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-full bg-error/15 text-error flex items-center justify-center">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-text-primary-light dark:text-text-primary-dark">
            404 — Page Not Found
          </h1>
          <p className="text-sm text-text-secondary-light dark:text-text-secondary-dark">
            The document or route you requested could not be found.
          </p>
        </div>
        <Link
          to="/editor"
          className="inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white transition-colors"
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
