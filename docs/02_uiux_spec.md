# Panduan Desain Antarmuka (UI/UX Design Specification)
**Fitur:** Advanced Markdown File Editor (`dotmdeditor.atwithworld.com`)  
**Desainer Utama:** Antigravity UI/UX Team  
**Platform Target:** Web Application (Responsive, WCAG AA Compliant, Tailwind CSS v4)

---

## 1. Struktur Layout & Hierarki Komponen UI

Aplikasi `dotmdeditor.atwithworld.com` menggunakan struktur layout **Workspace Tri-Pane / Multi-Column Hybrid** yang dioptimalkan untuk produktivitas tinggi. Layout ini memisahkan navigasi dokumen, area penulisan (editor), dan panel pratinjau (*live preview*).

### A. Hierarki Makro Layout (Root Layout)
```
+-----------------------------------------------------------------------------------+
| Top Navigation Bar (Global Header)                                                |
| [ Logo / dotmdeditor ] [ Doc Title Input ] [ Cloud Sync Status ] [ User Profile ] |
+-----------------------------------+-----------------------------------------------+
| Sidebar (Resizable)               | Main Editor Workspace                         |
| - New Document Button             | (Tergantung ViewMode: split, edit, preview)   |
| - Document Search / Filter        |                                               |
| - Document Tree / List            | +-------------------+ +---------------------+ |
|   * doc-1.md                      | | CodeMirror Editor | | Milkdown / Preview  | |
|   * architecture-spec.md          | | (Raw Content +    | | (YAML, Mermaid,     | |
| - Settings / Logout               | | Frontmatter)      | | LaTeX Rendered)     | |
|                                   | +-------------------+ +---------------------+ |
+-----------------------------------+-----------------------------------------------+
| Status Bar (Bottom Bar)                                                           |
| [ View Mode Toggle ] [ Line / Col: 42, 12 ] [ UTF-8 | Markdown ] [ Offline Badge ]|
+-----------------------------------------------------------------------------------+
```

### B. Komponen UI Utama & Spesifikasinya
1. **Global Header (`HeaderNav`)**:
   * **Tinggi:** `h-14` (56px).
   * **Struktur:** Flexbox dengan *space-between*. Berisi logo, breadcrumb/judul dokumen yang dapat diedit secara inline, tombol status sinkronisasi cloud, dan menu dropdown avatar profil user (Better Auth).
2. **Document Sidebar (`DocSidebar`)**:
   * **Lebar:** Default `w-64` (256px), dapat diubah ukurannya (*resizable* max `w-96`) atau disembunyikan (*collapsible* ke `w-0` dengan tombol toggle di header).
   * **Struktur:** Search bar di bagian atas, daftar dokumen berformat list item dengan ikon file Markdown, indikator status *dirty* (titik kecil jika belum tersimpan), dan menu aksi cepat (*rename, delete*).
3. **Editor Workspace (`EditorPane`)**:
   * **Mode Tampilan (`ViewMode`)**:
     * `split`: 50% lebar untuk CodeMirror 6 (Input) & 50% untuk Live Preview.
     * `edit`: 100% lebar untuk CodeMirror 6 (Fokus penuh menulis).
     * `preview`: 100% lebar untuk Pratinjau hasil render (YAML Frontmatter, Mermaid, KaTeX).
   * **Gutter & Line Numbers:** Ditampilkan di sisi kiri editor kode untuk memudahkan navigasi baris kode.
4. **Status Bar (`StatusBar`)**:
   * **Tinggi:** `h-8` (32px).
   * **Struktur:** Menampilkan posisi kursor aktif (`Line X, Col Y`), jumlah kata (*word count*), mode tampilan aktif, serta indikator jaringan (*Online / Offline*).

---

## 2. Skema Warna (Color Palette & Dark/Light Mode)

Aplikasi mendukung **Light Mode** dan **Dark Mode** secara otomatis berdasarkan preferensi sistem atau pilihan manual pengguna yang persisten di local storage, dibangun di atas utilitas **Tailwind CSS v4** dengan direktif `@theme`.

### A. Token Warna CSS (`@theme`)
```css
@theme {
  /* Light Mode Palette */
  --color-canvas-light: #ffffff;
  --color-surface-light: #f8fafc; /* Slate 50 */
  --color-surface-muted-light: #f1f5f9; /* Slate 100 */
  --color-border-light: #e2e8f0; /* Slate 200 */
  --color-text-primary-light: #0f172a; /* Slate 900 */
  --color-text-secondary-light: #475569; /* Slate 600 */
  
  /* Dark Mode Palette */
  --color-canvas-dark: #090d16; /* Deep Edge Blue-Black */
  --color-surface-dark: #0f172a; /* Slate 900 */
  --color-surface-muted-dark: #1e293b; /* Slate 800 */
  --color-border-dark: #334155; /* Slate 700 */
  --color-text-primary-dark: #f8fafc; /* Slate 50 */
  --color-text-secondary-dark: #94a3b8; /* Slate 400 */

  /* Brand / Action Colors (Cloudflare / Developer aesthetic) */
  --color-brand-500: #f48120; /* Cloudflare Orange Primary */
  --color-brand-600: #e06d12;
  --color-accent-blue: #0051c3; /* Cloudflare Blue Accent */
  
  /* Status Colors */
  --color-success: #10b981; /* Emerald 500 */
  --color-warning: #f59e0b; /* Amber 500 */
  --color-error: #ef4444; /* Red 500 */
}
```

### B. Matriks Penggunaan Warna (Light vs Dark)
| Elemen UI | Light Mode (`class="light"`) | Dark Mode (`class="dark"`) | Keterangan Aksesibilitas (WCAG) |
| :--- | :--- | :--- | :--- |
| **Canvas / Background** | `--color-canvas-light` (`#ffffff`) | `--color-canvas-dark` (`#090d16`) | Kontras tinggi terhadap teks utama (> 7:1) |
| **Sidebar / Panels** | `--color-surface-light` (`#f8fafc`) | `--color-surface-dark` (`#0f172a`) | Membedakan area navigasi dengan kanvas utama |
| **Batas Garis (Border)** | `--color-border-light` (`#e2e8f0`) | `--color-border-dark` (`#334155`) | Garis pemisah komponen yang jelas tanpa menyilaukan |
| **Teks Utama** | `--color-text-primary-light` (`#0f172a`) | `--color-text-primary-dark` (`#f8fafc`) | Memenuhi standar WCAG AAA untuk teks body |
| **Teks Sekunder** | `--color-text-secondary-light` (`#475569`) | `--color-text-secondary-dark` (`#94a3b8`) | Untuk label, timestamp, dan ikon pasif |
| **Tombol Aksi Utama** | `--color-brand-500` (`#f48120`) | `--color-brand-500` (`#f48120`) | Fokus tinggi untuk CTA (Create / Save) |

---

## 3. Tipografi & Skala Teks

Menggunakan sistem tipografi modern berbasis sans-serif untuk antarmuka aplikasi dan monospace untuk editor teks Markdown guna memastikan keterbacaan kode yang optimal.

* **Font UI (Antarmuka & Navigasi):** Inter, system-ui, -apple-system, sans-serif.
* **Font Editor (Kode & Markdown Raw):** JetBrains Mono, Fira Code, Consolas, monospace.

### Skala Tipografi
| Nama Level | Ukuran (Desktop) | Line Height | Berat (Weight) | Penggunaan Utama |
| :--- | :--- | :--- | :--- | :--- |
| **Display / H1** | `2rem` (32px) | `1.25` | Bold (`700`) | Judul Halaman Utama / Welcome Dashboard |
| **Heading 2 (H2)** | `1.5rem` (24px) | `1.35` | Semibold (`600`) | Judul Modal / Seksi Utama |
| **Heading 3 (H3)** | `1.125rem` (18px)| `1.4` | Semibold (`600`) | Judul Widget / Sidebar Header |
| **Body Large** | `1rem` (16px) | `1.5` | Regular (`400`) | Teks Utama Dokumen / Editor |
| **Body Default** | `0.875rem` (14px)| `1.5` | Regular (`400`) | Teks Antarmuka, Menu, Tombol |
| **Caption / Meta** | `0.75rem` (12px) | `1.4` | Medium (`500`) | Label Status Bar, Shortcut Badge, Timestamp |

---

## 4. Ikonografi

Menggunakan pustaka ikon **Lucide React** (`lucide-react`) yang bersih, ringan, dan memiliki konsistensi geometri stroke 2px yang sangat cocok dengan desain aplikasi developer-centric.

### Daftar Ikon Utama & Pemetaannya:
* **File & Dokumen:** `FileText` (Dokumen baru/list), `FolderOpen` (Manajemen file), `FileCode` (File Markdown).
* **Aksi Editor:** `Columns` (Split View), `Edit3` (Edit Mode), `Eye` (Preview Mode), `Save` (Simpan Manual).
* **Fitur Advanced:** `FileCode2` (YAML Frontmatter), `Network` (Mermaid Diagram), `Calculator` (KaTeX Math).
* **Navigasi & Cloud:** `Cloud` / `CloudCheck` (Status Sinkronisasi D1), `LogOut` (Keluar Sesi Better Auth), `Settings` (Pengaturan Akun), `Menu` / `PanelLeftClose` (Toggle Sidebar).
* **Status & Feedback:** `Loader2` (Loading state), `AlertCircle` (Error state), `WifiOff` (Offline mode), `CheckCircle2` (Success state).

---

## 5. Spacing, Padding, Corner Radius, & State UI

### A. Sistem Grid & Spacing (Mengikuti Skala Tailwind v4)
* **Spacing Dasar:** Kelipatan `4px` (`space-1` = 4px, `space-2` = 8px, `space-3` = 12px, `space-4` = 16px, `space-6` = 24px, `space-8` = 32px).
* **Padding Kontainer Workspace:** `p-4` (16px) pada layar desktop, `p-2` (8px) pada perangkat mobile.
* **Corner Radius (`border-radius`):**
  * Tombol & Input Field: `rounded-lg` (8px).
  * Panel, Card, & Sidebar Container: `rounded-xl` (12px).
  * Badge & Tag kecil: `rounded-md` (6px).

---

### B. Perilaku Tampilan untuk Tiap State UI

#### 1. Loading State
* **Kapan Ditampilkan:** Saat verifikasi sesi Better Auth di middleware TanStack Router, proses migrasi/fetch query database D1 di Server Functions, atau inisialisasi editor Milkdown.
* **Visual & Perilaku:**
  * Area editor menampilkan struktur *Skeleton Screen* dengan animasi denyut (`animate-pulse bg-slate-200 dark:bg-slate-800 rounded-lg`).
  * Header menampilkan ikon mutar halus (`Lucide: Loader2 animate-spin text-orange-500`).
  * Interaksi tombol dinonaktifkan (`pointer-events-none opacity-60`).

#### 2. Error State
* **Kapan Ditampilkan:** Kegagalan autentikasi Better Auth, rute dokumen tidak ditemukan (`404`), atau kegagalan query database D1 (`atwithworld-website-db`).
* **Visual & Perilaku:**
  * Menampilkan komponen Banner Error terpusat dengan border merah (`border-red-500/50 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300`).
  * Disertai ikon `AlertCircle`, pesan deskriptif error dari server, dan tombol aksi pemulihan `[Try Again]` atau `[Return to Dashboard]`.
  * Toast Notification bergeser masuk dari pojok kanan atas untuk error non-fatal (misal: gagal auto-save cloud).

#### 3. Offline / Disconnected State
* **Kapan Ditampilkan:** Saat koneksi internet terputus di tengah sesi pengeditan dokumen.
* **Visual & Perilaku:**
  * Status bar mengubah badge Cloud Sync menjadi warna amber dengan ikon `WifiOff`: *"Offline mode - saving to local storage"*.
  * Tombol simpan cloud dinonaktifkan, namun pengetikan tetap berjalan normal dengan penyimpanan otomatis (*Auto-Save*) ke browser `LocalStorage`.
  * Banner peringatan tipis muncul di bawah Global Header memberitahu status offline tanpa mengganggu area kerja editor.

#### 4. Empty State
* **Kapan Ditampilkan:** Saat user mengakses rute `/editor` namun belum memiliki dokumen satupun di database D1 miliknya.
* **Visual & Perilaku:**
  * Menampilkan *Welcome Dashboard* di tengah layar (*Centered Empty State*).
  * Ilustrasi ikon dokumen besar (`FileText` ukuran `48px` dengan aksen warna `--color-brand-500`).
  * Teks ajakan: *"No documents found. Start your advanced markdown journey by creating your first file."*
  * Tombol aksi primer yang mencolok: `[ + Create New Markdown Document ]`.

#### 5. Connected / Ready & Active State
* **Kapan Ditampilkan:** Kondisi operasional normal di mana user terautentikasi dan data tersinkronisasi.
* **Visual & Perilaku:**
  * Status Bar menampilkan indikator hijau dengan teks *"Cloud Synced"* dan ikon `CloudCheck`.
  * Editor merespons interaksi kursor dengan *smooth transition* pada mode Split/Edit/Preview.
  * Tombol aksi aktif memiliki efek *hover* halus (`transition-colors duration-150 ease-in-out hover:bg-slate-100 dark:hover:bg-slate-800`).

---
*Dokumen spesifikasi UI/UX ini siap diimplementasikan langsung oleh Frontend Engineer menggunakan React 19, TanStack Start, dan Tailwind CSS v4 sesuai standar arsitektur Cloudflare Workers.*