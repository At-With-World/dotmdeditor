# AGENTS.md — Engineering Guide for `dotmdeditor`

This repository is a Markdown writing workspace built with **TanStack Start**, **React 19**, **Cloudflare Workers + D1**, **Drizzle ORM**, **Better Auth**, **CodeMirror 6**, and **Tailwind CSS v4**.

All code follows **Clean Architecture** and **explicit Finite State Machines (FSMs)**. Follow these rules on every change so UX, DX, and AX stay consistently high.

---

## 1. Architecture & Dependency Rule

Dependencies MUST only point **inward** (`Interface/UI/Server` -> `Infrastructure` -> `Application` -> `Domain`):

```text
src/
├── domain/                  # Layer 1: Pure business rules (ZERO framework/DB/DOM deps)
│   ├── entities/            # Pure domain types & normalizers (document, folder, share, user, ui)
│   ├── services/            # Pure logic (markdown/frontmatter parsing, folder tree, cycle detection)
│   ├── repositories/        # Port interfaces (DocumentRepository, FolderRepository, ShareRepository, ports)
│   └── state-machines/      # Pure discriminated-union FSM reducers + unit tests
├── application/             # Layer 2: Use cases (depends ONLY on src/domain/)
│   ├── documents/           # createDocumentUseCases
│   ├── folders/             # createFolderUseCases
│   └── shares/              # createShareUseCases
├── infrastructure/          # Layer 3: Drivers & adapters
│   ├── db/                  # Drizzle schema (schema.ts) + D1 repository implementations
│   ├── auth/                # Better Auth config + single session-provider.ts
│   ├── security/            # Web Crypto token/ID generators + system clock
│   └── browser/             # localStorage adapters (drafts, preferences) + DOM file download
├── server/                  # Layer 4a: Thin TanStack Start RPC entrypoints + composition root (container.ts)
├── components/              # Layer 4b: React UI presentation components
├── lib/                     # Client hooks binding FSMs to React effects (use-document-sync, use-clipboard, use-theme)
└── routes/                  # TanStack Router file-based routes
```

### Hard Boundaries (Never Violate)
1. **`src/domain/`** MUST NOT import from `drizzle-orm`, `@tanstack/*`, `better-auth`, `cloudflare:workers`, `react`, or access `window`/`document`.
2. **`src/application/`** MUST ONLY import from `src/domain/`. All I/O (DB, clock, UUIDs, crypto tokens) MUST be injected through port interfaces.
3. **`src/server/*.functions.ts`** MUST remain thin RPC adapters: validate input with `zod`, check auth via `src/infrastructure/auth/session-provider.ts`, set HTTP headers if needed, and delegate to `createServerContainer()`. Never put raw Drizzle queries or business rules inside server functions.
4. **Never duplicate `requireSession()`** — always import `requireSession` / `getOptionalSession` from `src/infrastructure/auth/session-provider.ts`.
5. **UI components & routes** MUST import domain types from `src/domain/entities/*` (never `FolderEntity` / `MarkdownDocumentEntity` from DB schema) and browser I/O from `src/infrastructure/browser/*`.

---

## 2. Explicit State Machines (No Boolean Soup)

Whenever a UI flow or async lifecycle has 2+ interacting states (loading/error/mutating, inline edit/delete/drag/modal, autosave/offline/sync), **do not** stack independent `useState` booleans or `string | null | undefined` sentinels.

Instead:
1. Model it as a **pure discriminated-union reducer** in `src/domain/state-machines/<name>.machine.ts` (zero React imports).
2. Bind side effects (timers, network, storage) in a dedicated hook in `src/lib/` or component `useReducer`.
3. Add unit tests for all critical transitions and impossible-state guards in `src/domain/state-machines/__tests__/state-machines.test.ts`.

Existing FSMs (reuse or extend these before creating new ones):
- `document-sync.machine.ts` (`use-document-sync.ts`) — Editor hydration, autosave debounce, in-flight revision tracking, offline drafts, reconnect sync.
- `share-modal.machine.ts` — Share dialog load/error/private/shared + rotate-confirmation substates.
- `sidebar-interaction.machine.ts` — Mutually-exclusive sidebar rename, delete confirm, create folder, move modal, drag-and-drop.
- `auth-form.machine.ts` — Sign-in / sign-up mode & submission lifecycle.
- `mermaid-render.machine.ts` — `empty` | `rendering` | `rendered` | `error`.
- `folder-creation.machine.ts` — Dashboard inline folder creation (`closed` | `open` | `submitting`).
- `clipboard.machine.ts` (`use-clipboard.ts`) — Copy feedback with automatic timer cleanup.

---

## 3. Workflow for Adding or Changing Features

1. **Domain first**: Add/update entities, pure services, repository port methods, or FSM transitions in `src/domain/`.
2. **Use case next**: Implement business rules in `src/application/` using only injected ports.
3. **Adapters**: Implement D1 queries in `src/infrastructure/db/` or browser I/O in `src/infrastructure/browser/`.
4. **Wire & expose**: Wire in `src/server/container.ts`, add thin Zod-validated `createServerFn` in `src/server/*.functions.ts`, and consume in `src/routes/` or `src/components/`.
5. **Test**: Add/update pure unit tests in `src/domain/state-machines/__tests__/` and `src/application/__tests__/` (using in-memory ports — no D1/Cloudflare runtime needed).

---

## 4. Project Gotchas

- **Node native test imports**: In `src/domain/` and `src/application/`, keep `.ts` extensions on runtime value imports (e.g. `import { parseFrontmatter } from '../../domain/services/markdown.ts';`) so `npm test` runs directly under Node 24 without a build step. `tsconfig.json` has `allowImportingTsExtensions: true`.
- **Drizzle schema path**: Canonical schema is `src/infrastructure/db/schema.ts` (referenced by `drizzle.config.ts`). Do not edit `src/shared/db/schema.ts` directly — it is a backwards-compatible re-export.
- **Generated files**: Never hand-edit `src/routeTree.gen.ts` or `worker-configuration.d.ts` (run `npm run cf-typegen` if Wrangler bindings change).

---

## 5. Mandatory Verification Gate

Before finishing any task, run and verify all three pass with zero errors:

```bash
npm test && npm run typecheck && npm run build
```

For full architectural diagrams, FSM state tables, and cookbooks, read `docs/ARCHITECTURE.md`.
