# Product Requirements Document (PRD): Advanced Markdown (MD) File Editor (`dotmdeditor.atwithworld.com`)

## 1. Target Platform, Tech Stack, & Arsitektur
* **Target Platform:** Web Application yang di-hosting pada subdomain khusus **`dotmdeditor.atwithworld.com`**, terintegrasi langsung dengan custom domain utama Cloudflare **`atwithworld.com`** dan **`www.atwithworld.com`**.
* **Deployment & Cloud Infrastructure:** **Cloudflare Workers** (menggunakan `@cloudflare/vite-plugin ^1.70.2` dan `wrangler ^4.169.0`) dengan flag kompatibilitas `nodejs_compat`, **Cloudflare Custom Domain DNS Routing** untuk `dotmdeditor.atwithworld.com`, serta fitur **Observability & Traces** aktif.
* **CI/CD Pipelines (GitHub Actions):**
  * **`ci.yml` (Pull Request Validation):** Menjalankan validasi otomatis (TypeScript type-check, linting, dan build test) pada setiap *Pull Request* sebelum di-merge.
  * **`deploy.yml` (Main Deployment):** Otomatisasi *auto-typecheck*, *build*, *migrasi database D1 remote*, dan *deploy ke Cloudflare Workers* saat terjadi push ke branch `main`.
* **Tech Stack & Runtime:**
  * **Build Tool & Bundler:** **Vite 8** (`vite ^8.4.0`) dengan **@vitejs/plugin-react** (`@vitejs/plugin-react ^6.3.0`), `@tailwindcss/vite ^4.3.5`, dan `@cloudflare/vite-plugin ^1.70.2`.
  * **Runtime Environment:** Cloudflare Workers Edge Runtime (dengan dukungan `nodejs_compat`).
  * **Frontend & Fullstack Framework:** **React 19** (`react ^19.3.1`, `react-dom ^19.3.1`), **TanStack Start** (`@tanstack/react-start ^1.170.0`), dan **TanStack Router** (`@tanstack/react-router ^1.170.46`) dengan *file-based routing*, SSR, dan Server Functions.
  * **Autentikasi (Auth):** **Better Auth** (`better-auth ^1.7.29`) untuk manajemen autentikasi berbasis **Email & Password**, terintegrasi dengan Cloudflare D1 database dan middleware proteksi rute di TanStack Router.
  * **Database & ORM:** **Cloudflare D1** (Serverless SQLite Database di Edge) dengan binding database **`DB` → `atwithworld-website-db`**, dipadukan dengan **Drizzle ORM** (`drizzle-orm ^0.45.4`) dan **Drizzle Kit** (`drizzle-kit ^0.31.11`). Skema database didefinisikan di `src/shared/db/schema.ts` (termasuk tabel auth Better Auth dan dokumen) serta file migrasi di folder `drizzle/`.
  * **Language & Type Checking:** **TypeScript** (`^7.0.2` dengan `strict: true` dikonfigurasi penuh di dalam `tsconfig.json`).
  * **Styling & CSS Engine:** **Tailwind CSS v4** (`tailwindcss ^4.3.5`, `@tailwindcss/vite ^4.3.5`) menggunakan konfigurasi berbasis CSS (`@theme` di file CSS utama).
  * **Markdown Parser & Editor Core:** `Milkdown` / `CodeMirror 6` dengan ekstensi Markdown kustom (GFM, YAML Frontmatter, KaTeX/Math, Mermaid.js).
  * **State Management:** TanStack Router Search Params / Zustand (fully typed state).
  * **Storage:** Browser `LocalStorage` / `IndexedDB` untuk offline draft & Cloudflare D1 (`DB` binding ke `atwithworld-website-db` via Drizzle ORM) melalui TanStack Start Server Functions untuk sinkronisasi cloud dokumen terautentikasi.
* **Arsitektur:** Full-stack React app yang di-build menggunakan Vite 8 + TanStack Start, di-deploy ke Cloudflare Workers edge network melalui pipeline CI/CD GitHub Actions (`ci.yml` & `deploy.yml`) dengan custom domain routing (`dotmdeditor.atwithworld.com`), sistem autentikasi **Better Auth (Email & Password)**, terhubung ke database Cloudflare D1 (`DB` binding `atwithworld-website-db`) menggunakan **Drizzle ORM**, *strict type safety*, file-based routing (`app/routes/...`), SSR, Server Functions, observability traces, dan Tailwind CSS v4.

---

## 2. Ringkasan Fitur & Tujuan Pengguna
* **Ringkasan Fitur:** Editor Markdown berbasis web tingkat lanjut (advanced) yang diakses melalui custom domain **`dotmdeditor.atwithworld.com`** (terintegrasi dengan domain utama `atwithworld.com` & `www.atwithworld.com`), dilengkapi **dua workflow GitHub Actions (`ci.yml` untuk PR & `deploy.yml` untuk auto-typecheck, build, migrasi D1 remote, dan deploy ke Cloudflare Workers)**, **sistem autentikasi Email & Password menggunakan Better Auth (`better-auth ^1.7.29`)**, didukung Cloudflare Workers Edge infrastructure (`wrangler ^4.169.0`, `nodejs_compat`, observability aktif), penyimpanan berbasis database **Cloudflare D1** dengan binding **`DB` → `atwithworld-website-db`** dan **Drizzle ORM (`src/shared/db/schema.ts` & folder `drizzle/`)**, Vite 8, *strict TypeScript*, serta *Tailwind CSS v4*; dilengkapi file-based routing terproteksi rute (`/editor/$docId`), render real-time untuk YAML Frontmatter, diagram interaktif (Mermaid), persamaan matematika (LaTeX/KaTeX), serta sinkronisasi file aman per user via TanStack Server Functions di Edge.
* **Tujuan Pengguna (User Goals):** Memungkinkan pengguna untuk mendaftar, masuk, dan mengelola akun via **Email & Password** menggunakan Better Auth di subdomain `dotmdeditor.atwithworld.com`, lalu mengakses editor Markdown berkecepatan tinggi berbasis *edge* untuk membuat, mengedit, memvisualisasikan, dan menyinkronkan dokumen Markdown pribadi secara aman ke database Cloudflare D1 (`atwithworld-website-db`) menggunakan Drizzle ORM yang type-safe, dengan jaminan kualitas kode ketat melalui pipeline CI/CD GitHub Actions (`ci.yml` & `deploy.yml`).

---

## 3. Model Data (Entitas, Struct, & Interface)
*Seluruh model data didefinisikan secara eksplisit dengan TypeScript (`strict: true`) tanpa tipe `any`, selaras dengan skema Drizzle ORM di `src/shared/db/schema.ts`.*

### A. Better Auth & `MarkdownDocument` Interfaces
```typescript
export interface UserSession {
  readonly id: string;
  email: string;
  name: string;
  readonly createdAt: string;
}

export interface MarkdownDocument {
  readonly id: string;                       // UUID atau slug dokumen (digunakan di file-based route)
  userId: string;                            // ID pemilik dokumen (relasi ke user Better Auth)
  title: string;                             // Judul file (nama file tanpa ekstensi)
  frontmatter: Record<string, unknown>;      // Metadata YAML yang diparsing secara aman
  rawContent: string;                        // Konten mentah termasuk frontmatter
  bodyContent: string;                       // Konten tubuh Markdown (tanpa frontmatter)
  readonly createdAt: string;                // ISO Date string
  updatedAt: string;                         // ISO Date string
}
```

### B. Drizzle Schema Reference (`src/shared/db/schema.ts`)
*Ilustrasi definisi skema Drizzle ORM (termasuk tabel standar Better Auth untuk Email/Password dan tabel dokumen):*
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
```

### C. `EditorState`
```typescript
export type ViewMode = 'split' | 'edit' | 'preview';

export interface CursorPosition {
  readonly line: number;
  readonly ch: number;
}

export interface EditorState {
  readonly viewMode: ViewMode;
  readonly isDirty: boolean;
  readonly cursorPosition: CursorPosition;
  readonly activeAdvancedPlugins: readonly string[];
}
```

---

## 4. Daftar Requirement Fungsional & Alur Pengguna (User Flow)

### Requirement Fungsional (FR):
1. **FR-01 (GitHub Actions CI/CD Workflows):**
   * **`ci.yml`:** Menjalankan validasi otomatis (TypeScript type-check dengan `strict: true`, linting, dan build test Vite) pada setiap *Pull Request* baru.
   * **`deploy.yml`:** Otomatisasi *auto-typecheck*, *build*, *migrasi D1 remote*, dan *deploy ke Cloudflare Workers* saat push ke branch `main`.
2. **FR-02 (Better Auth - Email & Password):** Mengintegrasikan **Better Auth** (`better-auth ^1.7.29`) untuk menangani registrasi, login, dan autentikasi sesi berbasis Email & Password secara aman di Edge.
3. **FR-03 (Drizzle ORM & D1 Integration):** Menggunakan **Drizzle ORM** (`drizzle-orm ^0.45.4`) dan **Drizzle Kit** (`drizzle-kit ^0.31.11`) dengan skema tabel Better Auth (`user`, `session`, `account`) serta `markdown_documents` di `src/shared/db/schema.ts` (migrasi di `drizzle/`), terhubung ke **Cloudflare D1** via binding **`DB` → `atwithworld-website-db`**.
4. **FR-04 (Custom Domain & Cloudflare Routing):** Aplikasi dikonfigurasi dan di-routing dengan benar pada subdomain **`dotmdeditor.atwithworld.com`** di bawah zona DNS Cloudflare `atwithworld.com` / `www.atwithworld.com`.
5. **FR-05 (Cloudflare Workers & Edge Deployment):** Aplikasi di-deploy ke **Cloudflare Workers** menggunakan `@cloudflare/vite-plugin ^1.70.2` dan `wrangler ^4.169.0` dengan flag `nodejs_compat` aktif.
6. **FR-06 (Observability & Tracing):** Mengaktifkan fitur observability dan traces Cloudflare untuk memantau latensi SSR, performa query database D1 (`atwithworld-website-db`), dan error tracking secara *real-time*.
7. **FR-07 (Tailwind CSS v4 Styling):** Seluruh antarmuka dirancang menggunakan utilitas Tailwind CSS v4 (`tailwindcss ^4.3.5`, `@tailwindcss/vite ^4.3.5`) dengan direktif `@theme` kustom.
8. **FR-08 (Strict Type Safety):** Seluruh komponen, hook, state, schema Drizzle ORM, dan Server Functions wajib diimplementasikan menggunakan TypeScript dengan aturan `strict: true` aktif di `tsconfig.json`.
9. **FR-09 (File-Based Routing & Auth Middleware):** Menggunakan TanStack Router untuk routing dinamis dokumen (contoh: `/editor/$docId`) dengan dukungan SSR di Edge, validasi sesi Better Auth, dan type-safe params.
10. **FR-10 (Server Functions Processing & Sync):** Memanfaatkan TanStack Start Server Functions ber-tipe aman untuk verifikasi sesi Better Auth dan eksekusi query Drizzle ke database D1 (`DB`) melalui binding `atwithworld-website-db` (CRUD dokumen milik user yang sedang login).
11. **FR-11 (Advanced Markdown Parsing):** Sistem mendukung parsing dan rendering real-time untuk *YAML Frontmatter*, *Mermaid Diagrams*, dan *LaTeX Math* di panel preview.
12. **FR-12 (Dual-Mode / Split View & Auto-Save):** Pengguna dapat beralih mode tampilan (*Edit*, *Preview*, *Split-screen*) secara instan dengan sinkronisasi otomatis ke `LocalStorage` dan database D1 via Server Functions terautentikasi.

### User Flow:
1. **Validasi Pull Request (`ci.yml`):** Kontributor membuat PR; GitHub Actions (`ci.yml`) otomatis menjalankan type-check TypeScript dan build test untuk memastikan tidak ada error sebelum review.
2. **Auto-Deployment (`deploy.yml`):** Saat PR di-merge ke branch `main`, GitHub Actions (`deploy.yml`) menjalankan type-check, build Vite, migrasi database D1 remote (`atwithworld-website-db`), dan deploy ke Cloudflare Workers.
3. **Autentikasi (Sign Up / Sign In):** Pengguna mengakses **`dotmdeditor.atwithworld.com`**. Jika belum memiliki sesi, pengguna diarahkan ke halaman login/register Email & Password yang ditenagai oleh Better Auth.
4. **Akses Dashboard & Routing:** Setelah login berhasil, pengguna diarahkan ke dashboard editor. TanStack Router memicu rute dinamis terproteksi (`/editor/[docId]`), dan Server Functions mengambil data dokumen milik user tersebut dari Cloudflare D1 (`DB` binding `atwithworld-website-db`) menggunakan Drizzle ORM.
5. **Penulisan & Validasi Edge:** Pengguna mengetik konten Markdown. Setiap input divalidasi oleh state bertipe ketat. Server Functions memverifikasi sesi Better Auth sebelum menyimpan data ke database D1 secara asinkron.
6. **Penyimpanan & Export:** Pengguna menekan tombol save untuk menyinkronkan data ke cloud database atau mengunduh file `.md` hasil edit ke perangkat lokal.

---

## 5. State Aplikasi / Layar

* **Unauthenticated State:**
  * Ditampilkan saat user mencoba mengakses rute editor tanpa sesi aktif.
  * *Visual:* Form Login & Register Email & Password bersih menggunakan komponen bergaya Tailwind CSS v4.
* **Loading State:**
  * Ditampilkan saat verifikasi sesi Better Auth, navigasi rute TanStack Router (`pendingComponent`), atau saat Server Functions memproses query database D1 di Cloudflare Workers.
  * *Visual:* Skeleton loader bertipe generik dengan animasi Tailwind v4 (`animate-pulse`) pada area editor dan sidebar.
* **Connected / Ready State:**
  * Kondisi operasional penuh di mana user terautentikasi via Better Auth, dokumen berhasil dimuat dari database D1 via Drizzle ORM, dan indikator status menunjukkan "Synced / Ready".
* **Offline / Disconnected State:**
  * Terjadi jika koneksi internet terputus; aplikasi beralih ke mode lokal menggunakan `LocalStorage`, menampilkan banner ber-styling Tailwind v4: *"Offline mode - changes saved locally"*.
* **Error State:**
  * Ditampilkan jika kredensial login salah, sesi kedaluwarsa, rute dokumen tidak ditemukan (`404 Not Found`), atau terjadi kegagalan query database D1 (`atwithworld-website-db`).
  * *Visual:* Halaman error khusus rute atau *type-safe toast notification* dengan warna peringatan Tailwind.
* **Empty State:**
  * Ditampilkan pada rute root `/editor` ketika user belum memiliki dokumen aktif.
  * *Visual:* Tampilan *Welcome Dashboard* yang rapi dengan informasi profil user, tombol aksi primer `[Create New Document]`, dan daftar dokumen terbaru dari database.

---

## 6. Acceptance Criteria (Kriteria Keberhasilan)

1. **AC-01:** Workflow GitHub Actions **`ci.yml`** berhasil memvalidasi setiap Pull Request melalui pengecekan tipe TypeScript dan build test secara otomatis.
2. **AC-02:** Workflow GitHub Actions **`deploy.yml`** berhasil mengeksekusi *auto-typecheck*, *build*, *migrasi D1 remote* (`atwithworld-website-db`), dan *deployment* ke Cloudflare Workers secara mulus pada setiap push ke branch `main`.
3. **AC-03:** Sistem autentikasi berbasis **Email & Password** menggunakan **Better Auth** (`better-auth ^1.7.29`) terintegrasi dengan sukses di subdomain **`dotmdeditor.atwithworld.com`**, dengan middleware TanStack Router yang secara ketat memproteksi rute privat dari akses anonim.
4. **AC-04:** Aplikasi berhasil di-deploy ke **Cloudflare Workers** via **Wrangler** (`^4.169.0`) dengan konfigurasi `nodejs_compat` aktif, terhubung ke **Cloudflare D1** via binding **`DB` → `atwithworld-website-db`** dan **Drizzle ORM** (`src/shared/db/schema.ts`, migrasi di `drizzle/`), serta dapat diakses melalui custom domain `atwithworld.com` / `www.atwithworld.com`.
5. **AC-05:** Fitur observability dan traces Cloudflare aktif dan berhasil merekam metrik performa SSR, query database D1, serta eksekusi Server Functions secara *real-time*.
6. **AC-06:** Kompilasi TypeScript berjalan sukses tanpa error atau peringatan, dengan opsi `strict: true` aktif di `tsconfig.json` dan nihil penggunaan tipe `any`.
7. **AC-07:** Desain antarmuka konsisten dan responsif menggunakan utilitas Tailwind CSS v4 via `@tailwindcss/vite`.
8. **AC-08:** Diagram Mermaid dan rumus LaTeX/KaTeX ter-render secara akurat di panel preview secara real-time.
9. **AC-09:** TanStack Server Functions tervalidasi tipe datanya secara end-to-end dengan verifikasi sesi Better Auth, operasi CRUD database D1 via Drizzle ORM berjalan sukses per user, dan pengguna dapat mengekspor dokumen kembali ke format file `.md` dengan struktur metadata YAML Frontmatter yang valid.