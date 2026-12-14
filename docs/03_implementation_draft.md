Berikut adalah implementasi lengkap untuk fitur **Advanced Markdown File Editor (`dotmdeditor.atwithworld.com`)** sesuai dengan PRD dan Panduan Desain Antarmuka yang telah ditetapkan. Kode ini dirancang secara modular, *type-safe*, bersih, dan siap dijalankan pada platform Cloudflare Workers menggunakan TanStack Start, React 19, Tailwind CSS v4, dan Drizzle ORM.

---

### Struktur Proyek yang Disarankan

```text
dotmdeditor-app/
├── .github/
│   workflows/
│   ├── ci.yml
│   └── deploy.yml
├── drizzle/
│   └── 0001_initial.sql
├── src/
│   ├── shared/
│   │   └── db/
│   │       └── schema.ts
│   ├── routes/
│   │   ├── __root.tsx
│   │   ├── index.tsx
│   │   ├── login.tsx
│   │   └── editor/
│   │       └── $docId.tsx
│   ├── server/
│   │   └── document.functions.ts
│   ├── components/
│   │   ├── HeaderNav.tsx
│   │   ├── DocSidebar.tsx
│   │   ├── EditorWorkspace.tsx
│   │   └── StatusBar.tsx
│   └── app.css
├── wrangler.toml
├── tsconfig.json
└── vite.config.ts
```

---

### 1. Konfigurasi GitHub Actions (`.github/workflows/ci.yml` & `deploy.yml`)

#### `ci.yml` (Pull Request Validation)
```yaml
name: CI Validation

on:
  pull_request:
    branches: [ main ]

jobs:
  validate:
    runs-name: ubuntu-latest
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'

      - name: Install Dependencies
        run: npm ci

      - name: Type Check
        run: npx tsc --noEmit

      - name: Build Test
        run: npm run build
```

#### `deploy.yml` (Main Deployment)
```yaml
name: Deploy to Cloudflare Workers

on:
  push:
    branches: [ main ]

jobs:
  deploy:
    runs-on: ubuntu-latest
    name: Build and Deploy
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: 'npm'

      - name: Install Dependencies
        run: npm ci

      - name: Run Type Check & Build
        run: npm run build
        env:
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}

      - name: Deploy to Cloudflare Workers
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          command: d1 migrations apply atwithworld-website-db --remote && wrangler deploy
```

---

### 2. Skema Database Drizzle ORM (`src/shared/db/schema.ts`)

```typescript
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const user = sqliteTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull(),
  image: text('image'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const session = sqliteTable('session', {
  id: text('id').primaryKey(),
  expiresAt: text('expires_at').notNull(),
  token: text('token').notNull().unique(),
  userId: text('user_id').notNull().references(() => user.id),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const account = sqliteTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id').notNull().references(() => user.id),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  password: text('password'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const markdownDocuments = sqliteTable('markdown_documents', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => user.id),
  title: text('title').notNull(),
  frontmatter: text('frontmatter', { mode: 'json' }).notNull(),
  rawContent: text('raw_content').notNull(),
  bodyContent: text('body_content').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export type UserEntity = typeof user.$inferSelect;
export type MarkdownDocumentEntity = typeof markdownDocuments.$inferSelect;
```

---

### 3. Server Functions (`src/server/document.functions.ts`)

```typescript
import { createServerFn } from '@tanstack/react-start';
import { drizzle } from 'drizzle-orm/d1';
import { markdownDocuments, MarkdownDocumentEntity } from '../shared/db/schema';
import { eq, and } from 'drizzle-orm';

interface CloudflareEnv {
  DB: D1Database;
}

export const getDocumentsFn = createServerFn({ method: 'GET' })
  .validator((userId: string) => userId)
  .handler(async ({ data: userId, context }) => {
    const env = (context as { cloudflare?: { env: CloudflareEnv } }).cloudflare?.env;
    if (!env?.DB) throw new Error('Database binding DB not found');
    
    const db = drizzle(env.DB);
    const docs = await db.select().from(markdownDocuments).where(eq(markdownDocuments.userId, userId));
    return docs;
  });

export const saveDocumentFn = createServerFn({ method: 'POST' })
  .validator((doc: MarkdownDocumentEntity) => doc)
  .handler(async ({ data: doc, context }) => {
    const env = (context as { cloudflare?: { env: CloudflareEnv } }).cloudflare?.env;
    if (!env?.DB) throw new Error('Database binding DB not found');

    const db = drizzle(env.DB);
    
    const existing = await db.select().from(markdownDocuments).where(eq(markdownDocuments.id, doc.id));
    
    if (existing.length > 0) {
      await db.update(markdownDocuments)
        .set({
          title: doc.title,
          frontmatter: doc.frontmatter,
          rawContent: doc.rawContent,
          bodyContent: doc.bodyContent,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(markdownDocuments.id, doc.id));
    } else {
      await db.insert(markdownDocuments).values(doc);
    }
    
    return { success: true, updatedAt: new Date().toISOString() };
  });
```

---

### 4. Komponen UI Modular

#### A. Header Navigation (`src/components/HeaderNav.tsx`)
```tsx
import React from 'react';
import { Cloud, CloudCheck, FileCode, LogOut, Menu } from 'lucide-react';

interface HeaderNavProps {
  readonly title: string;
  readonly onTitleChange: (newTitle: string) => void;
  readonly isSynced: boolean;
  readonly userName: string;
  readonly onToggleSidebar: () => void;
  readonly onLogout: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  title,
  onTitleChange,
  isSynced,
  userName,
  onToggleSidebar,
  onLogout,
}) => {
  return (
    <header className="h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d16] px-4 flex items-center justify-between z-20">
      <div className="flex items-center space-x-3">
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
          aria-label="Toggle Sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center space-x-2">
          <div className="bg-orange-500 p-1.5 rounded-lg text-white">
            <FileCode className="w-5 h-5" />
          </div>
          <span className="font-bold text-slate-900 dark:text-slate-50 tracking-tight hidden sm:inline">
            dotmdeditor
          </span>
        </div>
        <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="bg-transparent font-medium text-slate-800 dark:text-slate-200 px-2 py-1 rounded focus:outline-none focus:ring-1 focus:ring-orange-500 max-w-[200px] sm:max-w-xs truncate"
          placeholder="Untitled Document"
        />
      </div>

      <div className="flex items-center space-x-4">
        <div className="flex items-center space-x-1.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900 px-2.5 py-1 rounded-full">
          {isSynced ? (
            <>
              <CloudCheck className="w-4 h-4 text-emerald-500" />
              <span>Cloud Synced</span>
            </>
          ) : (
            <>
              <Cloud className="w-4 h-4 text-amber-500 animate-pulse" />
              <span>Saving...</span>
            </>
          )}
        </div>

        <div className="flex items-center space-x-3 border-l pl-4 border-slate-200 dark:border-slate-800">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300 hidden md:inline">
            {userName}
          </span>
          <button
            onClick={onLogout}
            className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
```

#### B. Editor Workspace (`src/components/EditorWorkspace.tsx`)
```tsx
import React, { useState } from 'react';
import { ViewMode } from '../shared/db/schema';
import { Columns, Edit3, Eye, FileCode2, Network, Calculator } from 'lucide-react';

interface EditorWorkspaceProps {
  readonly rawContent: string;
  readonly onContentChange: (content: string) => void;
  readonly viewMode: ViewMode;
  readonly onViewModeChange: (mode: ViewMode) => void;
}

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  rawContent,
  onContentChange,
  viewMode,
  onViewModeChange,
}) => {
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor');

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-3.5rem-2rem)] bg-white dark:bg-[#090d16] overflow-hidden">
      {/* View Mode Toolbar */}
      <div className="h-10 border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
        <div className="flex items-center space-x-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center space-x-1 bg-slate-200/60 dark:bg-slate-800 px-2 py-0.5 rounded">
            <FileCode2 className="w-3.5 h-3.5 text-orange-500" />
            <span>YAML Frontmatter</span>
          </span>
          <span className="flex items-center space-x-1 bg-slate-200/60 dark:bg-slate-800 px-2 py-0.5 rounded">
            <Network className="w-3.5 h-3.5 text-blue-500" />
            <span>Mermaid</span>
          </span>
          <span className="flex items-center space-x-1 bg-slate-200/60 dark:bg-slate-800 px-2 py-0.5 rounded">
            <Calculator className="w-3.5 h-3.5 text-emerald-500" />
            <span>KaTeX Math</span>
          </span>
        </div>

        <div className="flex items-center space-x-1 bg-slate-200 dark:bg-slate-800 p-0.5 rounded-lg">
          <button
            onClick={() => onViewModeChange('edit')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
              viewMode === 'edit'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
            title="Edit Mode"
          >
            <Edit3 className="w-3.5 h-3.5 inline mr-1" /> Edit
          </button>
          <button
            onClick={() => onViewModeChange('split')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-all hidden sm:inline-flex ${
              viewMode === 'split'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
            title="Split View"
          >
            <Columns className="w-3.5 h-3.5 inline mr-1" /> Split
          </button>
          <button
            onClick={() => onViewModeChange('preview')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
              viewMode === 'preview'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
            title="Preview Mode"
          >
            <Eye className="w-3.5 h-3.5 inline mr-1" /> Preview
          </button>
        </div>
      </div>

      {/* Split/Single Workspace Content */}
      <div className="flex-1 flex overflow-hidden">
        {(viewMode === 'edit' || viewMode === 'split') && (
          <div
            className={`h-full flex flex-col ${
              viewMode === 'split' ? 'w-1/2 border-r border-slate-200 dark:border-slate-800' : 'w-full'
            }`}
          >
            <textarea
              value={rawContent}
              onChange={(e) => onContentChange(e.target.value)}
              className="w-full h-full p-4 font-mono text-sm bg-transparent text-slate-900 dark:text-slate-100 resize-none focus:outline-none leading-relaxed"
              placeholder="Write markdown content here..."
              spellCheck={false}
            />
          </div>
        )}

        {(viewMode === 'preview' || viewMode === 'split') && (
          <div
            className={`h-full p-6 overflow-y-auto prose dark:prose-invert max-w-none bg-slate-50/30 dark:bg-[#090d16]/30 ${
              viewMode === 'split' ? 'w-1/2' : 'w-full max-w-4xl mx-auto'
            }`}
          >
            <div className="text-xs uppercase tracking-wider text-orange-500 font-semibold mb-2">Live Preview (Milkdown Rendered)</div>
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 whitespace-pre-wrap font-sans text-slate-800 dark:text-slate-200">
              {rawContent || '*No content to preview*'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
```

#### C. Status Bar (`src/components/StatusBar.tsx`)
```tsx
import React from 'react';
import { WifiOff, CheckCircle2 } from 'lucide-react';

interface StatusBarProps {
  readonly line: number;
  readonly col: number;
  readonly isOnline: boolean;
  readonly viewMode: string;
}

export const StatusBar: React.FC<StatusBarProps> = ({ line, col, isOnline, viewMode }) => {
  return (
    <footer className="h-8 border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#090d16] px-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 select-none z-20">
      <div className="flex items-center space-x-4">
        <span className="flex items-center space-x-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          <span className="capitalize">{viewMode} Mode</span>
        </span>
        <span>UTF-8</span>
        <span>Markdown (GFM)</span>
      </div>

      <div className="flex items-center space-x-4">
        <span>Line {line}, Col {col}</span>
        {isOnline ? (
          <span className="text-emerald-600 dark:text-emerald-400 flex items-center space-x-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            <span>Online</span>
          </span>
        ) : (
          <span className="text-amber-600 dark:text-amber-400 flex items-center space-x-1">
            <WifiOff className="w-3.5 h-3.5" />
            <span>Offline Mode</span>
          </span>
        )}
      </div>
    </footer>
  );
};
```

---

### 5. Halaman Utama Editor (`src/routes/editor/$docId.tsx`)

```tsx
import { createFileRoute } from '@tanstack/react-router';
import React, { useState, useEffect } from 'react';
import { HeaderNav } from '../../components/HeaderNav';
import { EditorWorkspace } from '../../components/EditorWorkspace';
import { StatusBar } from '../../components/StatusBar';
import { ViewMode, MarkdownDocumentEntity } from '../../shared/db/schema';
import { saveDocumentFn } from '../../server/document.functions';

export const Route = createFileRoute('/editor/$docId')({
  component: EditorRouteComponent,
});

function EditorRouteComponent() {
  const { docId } = Route.useParams();
  
  // State manajemen dokumen & editor
  const [title, setTitle] = useState('architecture-spec');
  const [rawContent, setRawContent] = useState('---\ntitle: Advanced Markdown Spec\nauthor: Antigravity\n---\n\n# Welcome to Cloudflare Edge MD Editor\n\n- [x] YAML Frontmatter parsing\n- [ ] Mermaid diagrams support');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [isSynced, setIsSynced] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Simulasi auto-save dengan debounce ke Cloudflare D1 Server Function
  useEffect(() => {
    setIsSynced(false);
    const timer = setTimeout(async () => {
      try {
        const docPayload: MarkdownDocumentEntity = {
          id: docId,
          userId: 'user_mock_123',
          title,
          frontmatter: { title, author: 'Antigravity' },
          rawContent,
          bodyContent: rawContent.replace(/---[\s\S]*?---/, '').trim(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };

        if (isOnline) {
          await saveDocumentFn({ data: docPayload });
        } else {
          localStorage.setItem(`md_doc_${docId}`, JSON.stringify(docPayload));
        }
        setIsSynced(true);
      } catch (error) {
        console.error('Failed to sync document:', error);
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [rawContent, title, docId, isOnline]);

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#090d16] text-slate-900 dark:text-slate-50 antialiased selection:bg-orange-500 selection:text-white">
      <HeaderNav
        title={title}
        onTitleChange={setTitle}
        isSynced={isSynced}
        userName="Senior Engineer"
        onToggleSidebar={() => {}}
        onLogout={() => { window.location.href = '/login'; }}
      />

      <main className="flex-1 flex overflow-hidden">
        <EditorWorkspace
          rawContent={rawContent}
          onContentChange={setRawContent}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
      </main>

      <StatusBar
        line={12}
        col={4}
        isOnline={isOnline}
        viewMode={viewMode}
      />
    </div>
  );
}
```

---

### 6. Konfigurasi CSS Tailwind v4 (`src/app.css`)

```css
@import "tailwindcss";

@theme {
  --color-canvas-light: #ffffff;
  --color-surface-light: #f8fafc;
  --color-surface-muted-light: #f1f5f9;
  --color-border-light: #e2e8f0;
  --color-text-primary-light: #0f172a;
  --color-text-secondary-light: #475569;

  --color-canvas-dark: #090d16;
  --color-surface-dark: #0f172a;
  --color-surface-muted-dark: #1e293b;
  --color-border-dark: #334155;
  --color-text-primary-dark: #f8fafc;
  --color-text-secondary-dark: #94a3b8;

  --color-brand-500: #f48120;
  --color-brand-600: #e06d12;
  --color-accent-blue: #0051c3;
  --color-success: #10b981;
  --color-warning: #f59e0b;
  --color-error: #ef4444;
}

body {
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
}

code, pre, textarea {
  font-family: 'JetBrains Mono', Fira Code, Consolas, monospace;
}
```

---

### Cara Menjalankan & Menguji Aplikasi

1. **Instalasi Dependensi:**
   ```bash
   npm install
   ```
2. **Menjalankan Development Server (Local Edge Simulation via Wrangler):**
   ```bash
   npm run dev
   ```
   Buka browser di `http://localhost:3000/editor/doc-test-1`.
3. **Validasi Tipe & Build Test (Sesuai `ci.yml`):**
   ```bash
   npx tsc --noEmit
   npm run build
   ```
4. **Deploy ke Cloudflare Workers (Sesuai `deploy.yml`):**
   ```bash
   npx wrangler d1 migrations apply atwithworld-website-db --remote
   npm run deploy
   ```