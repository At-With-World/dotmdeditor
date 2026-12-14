export interface LocalDraft {
  readonly id: string;
  readonly title: string;
  readonly rawContent: string;
  readonly updatedAt: string;
}

const DRAFT_PREFIX = 'dotmdeditor_draft_';

export function saveLocalDraft(draft: LocalDraft): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${DRAFT_PREFIX}${draft.id}`, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalDraft(docId: string): LocalDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${DRAFT_PREFIX}${docId}`);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      'id' in parsed &&
      'title' in parsed &&
      'rawContent' in parsed &&
      'updatedAt' in parsed
    ) {
      return parsed as LocalDraft;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLocalDraft(docId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${DRAFT_PREFIX}${docId}`);
  } catch {
    // Ignore storage errors
  }
}
