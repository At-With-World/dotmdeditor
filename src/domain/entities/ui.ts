export type ViewMode = 'split' | 'edit' | 'preview';

export type ThemeMode = 'light' | 'dark';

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

export interface ToastMessage {
  readonly id: string;
  readonly type: 'success' | 'error';
  readonly message: string;
}
