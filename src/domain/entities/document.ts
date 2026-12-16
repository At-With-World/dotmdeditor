export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export type FrontmatterData = Record<string, JsonValue>;

export interface MarkdownDocument {
  readonly id: string;
  readonly userId: string;
  readonly folderId: string | null;
  readonly title: string;
  readonly frontmatter: FrontmatterData;
  readonly rawContent: string;
  readonly bodyContent: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LocalDraft {
  readonly id: string;
  readonly title: string;
  readonly rawContent: string;
  readonly updatedAt: string;
}

export interface PublicSharedDocument {
  readonly title: string;
  readonly rawContent: string;
  readonly updatedAt: string;
  readonly sharedAt: string;
  readonly expiresAt: string | null;
  readonly allowDownload: boolean;
  readonly allowDownloadPdf: boolean;
}

export const DEFAULT_DOCUMENT_TITLE = 'Untitled note';

export function normalizeDocumentTitle(title: string, fallback = DEFAULT_DOCUMENT_TITLE): string {
  const trimmed = title.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}
