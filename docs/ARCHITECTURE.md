# Architecture & Engineering Reference (`dotmdeditor`)

This document complements [AGENTS.md](../AGENTS.md) with deeper architectural details, layer diagrams, and the complete catalog of Finite State Machines (FSMs).

---

## 1. Clean Architecture Layers

```mermaid
flowchart TB
  subgraph Interface["Layer 4: Interface & Delivery"]
    Routes["src/routes/** (TanStack Router)"]
    Components["src/components/** (React UI)"]
    ServerFns["src/server/*.functions.ts (Zod + createServerFn)"]
    Container["src/server/container.ts (Composition Root)"]
  end

  subgraph Infra["Layer 3: Infrastructure & Adapters"]
    D1Repos["src/infrastructure/db/d1-*.repository.ts"]
    Schema["src/infrastructure/db/schema.ts (Drizzle)"]
    Auth["src/infrastructure/auth/ (Better Auth + session-provider)"]
    Crypto["src/infrastructure/security/crypto-adapters.ts"]
    Browser["src/infrastructure/browser/ (localStorage + file download)"]
  end

  subgraph App["Layer 2: Application Use Cases"]
    DocUC["src/application/documents/document.use-cases.ts"]
    FolderUC["src/application/folders/folder.use-cases.ts"]
    ShareUC["src/application/shares/share.use-cases.ts"]
  end

  subgraph Domain["Layer 1: Domain Core (Zero Framework/IO Deps)"]
    Entities["src/domain/entities/*"]
    Services["src/domain/services/*"]
    Ports["src/domain/repositories/*"]
    FSMs["src/domain/state-machines/*"]
  end

  Routes --> Components
  Routes --> ServerFns
  Routes --> Browser
  Components --> FSMs
  Components --> Services
  ServerFns --> Container
  ServerFns --> Auth
  Container --> D1Repos
  Container --> Crypto
  Container --> DocUC
  Container --> FolderUC
  Container --> ShareUC
  D1Repos --> Schema
  D1Repos --> Ports
  DocUC --> Ports
  FolderUC --> Ports
  ShareUC --> Ports
  DocUC --> Services
  FolderUC --> Services
  ShareUC --> Entities
```

### Layer Responsibilities

| Layer | Directory | Allowed Dependencies | Prohibited |
|---|---|---|---|
| **Domain** | `src/domain/` | Pure TS, `yaml` (frontmatter parser) | React, Drizzle, TanStack, Cloudflare Workers, `window`/`document`, `localStorage` |
| **Application** | `src/application/` | `src/domain/` only | Direct DB queries, `crypto.randomUUID()` / `Date.now()` (use injected `IdGenerator`/`Clock`), HTTP/request APIs |
| **Infrastructure** | `src/infrastructure/` | `src/domain/`, Drizzle, Better Auth, Cloudflare Workers, Web/DOM APIs | React components, UI state |
| **Server Entrypoints** | `src/server/` | `src/application/`, `src/infrastructure/`, `zod`, `@tanstack/react-start` | Business rules, raw SQL/Drizzle queries |
| **UI & Routes** | `src/components/`, `src/routes/`, `src/lib/` | `src/domain/`, `src/infrastructure/browser/`, `src/server/*.functions.ts`, React/Router | Raw DB schema imports (`src/infrastructure/db/schema.ts`) |

---

## 2. Explicit Finite State Machines Catalog

All state machines live in `src/domain/state-machines/` as pure, zero-dependency reducers.

| Machine | File | States | Key Invariants Enforced |
|---|---|---|---|
| **Document Sync** | `document-sync.machine.ts` (hook: `src/lib/use-document-sync.ts`) | `hydrating`, `synced`, `dirty`, `saving`, `offline_dirty`, `error` | Tracks `revision` vs `inFlightRevision` so edits made during an in-flight save never get overwritten or falsely marked `synced`. Prevents infinite retry loops on error and only auto-syncs on offline -> online transition. |
| **Share Modal** | `share-modal.machine.ts` | `loading`, `load_error`, `private`, `shared` (`idle` \| `confirming_rotate` \| `mutating`) | Impossible to confirm token rotation while private, or show loading + error simultaneously. |
| **Sidebar Interaction** | `sidebar-interaction.machine.ts` | `idle`, `creating_folder`, `renaming_doc`, `confirming_delete_doc`, `renaming_folder`, `confirming_delete_folder`, `moving`, `dragging` | Guarantees at most one inline edit, delete confirmation, move modal, folder creation, or drag operation is active at once. |
| **Auth Form** | `auth-form.machine.ts` | `mode: signin \| signup`, `submission: idle \| submitting \| error` | Blocks mode switching while submitting; clears stale errors on mode switch. |
| **Mermaid Render** | `mermaid-render.machine.ts` | `empty`, `rendering`, `rendered`, `error` | Distinguishes empty input from loading so empty `mermaid` fences never get stuck on *"Drawing diagram"*. |
| **Folder Creation** | `folder-creation.machine.ts` | `closed`, `open`, `submitting` | Prevents duplicate submissions and keeps input text scoped to open/submitting states. |
| **Clipboard Copy** | `clipboard.machine.ts` (hook: `src/lib/use-clipboard.ts`) | `idle`, `copied`, `failed` | Resets cleanly after timeout and clears timers on unmount or rapid re-copy. |

---

## 3. Cookbooks

### Adding a New Backend Capability
1. Define or extend the domain entity in `src/domain/entities/` and repository port method in `src/domain/repositories/`.
2. Implement the business logic in `src/application/<feature>/<feature>.use-cases.ts`.
3. Implement the Drizzle D1 query in `src/infrastructure/db/d1-<feature>.repository.ts`.
4. Add a thin `createServerFn` with Zod validation in `src/server/<feature>.functions.ts` calling `requireSession(...)` and `createServerContainer()`.
5. Add unit tests in `src/application/__tests__/use-cases.test.ts` using the in-memory repository fakes.

### Adding a New UI State Machine
1. Create `src/domain/state-machines/<name>.machine.ts` exporting `State`, `Event`, initial state, and a pure `reducer(state, event)`.
2. Re-export it from `src/domain/state-machines/index.ts`.
3. Add transition & impossible-state tests in `src/domain/state-machines/__tests__/state-machines.test.ts`.
4. Consume via `useReducer` in the component (or wrap side effects in a custom hook under `src/lib/`).

---

## 4. Compatibility Facades

- `src/shared/db/schema.ts` re-exports `src/infrastructure/db/schema.ts`.
- `src/shared/types.ts` re-exports domain & DB types.
- `src/lib/markdown.ts`, `src/lib/folder-tree.ts`, and `src/lib/local-drafts.ts` re-export from `src/domain/services/` and `src/infrastructure/browser/`.

New code should import directly from `src/domain/*` and `src/infrastructure/*`.

---

## 5. Verification Commands

```bash
npm test          # Runs Node 24 native unit tests for all FSMs & use cases (~80ms)
npm run typecheck # Strict TypeScript check (tsc --noEmit)
npm run build     # Full Vite client + Cloudflare Workers SSR production build
```
