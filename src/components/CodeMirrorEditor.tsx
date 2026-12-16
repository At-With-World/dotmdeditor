import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  highlightActiveLine,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import {
  syntaxHighlighting,
  HighlightStyle,
} from '@codemirror/language';
import { tags } from '@lezer/highlight';
import type { CursorPosition, ThemeMode } from '../domain/entities/ui';
import {
  applyBlockHeadingPrefix,
  type BlockTextStyle,
} from '../domain/services/markdown';

export type FormatAction =
  | BlockTextStyle
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strikethrough'
  | 'list'
  | 'orderedList'
  | 'checklist'
  | 'quote'
  | 'inlineCode'
  | 'codeBlock'
  | 'table'
  | 'mermaid'
  | 'hr'
  | 'link';

export interface CodeMirrorEditorHandle {
  readonly applyFormat: (action: FormatAction) => void;
  readonly insertText: (text: string) => void;
}

interface CodeMirrorEditorProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onCursorChange: (pos: CursorPosition) => void;
  readonly onImageFiles?: (files: File[]) => void;
  readonly theme: ThemeMode;
  readonly editorRef?: React.Ref<CodeMirrorEditorHandle>;
}

const lightTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#f8f6f2',
      color: '#1c1916',
    },
    '.cm-content': {
      caretColor: '#c2551a',
      padding: '28px 32px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(194, 85, 26, 0.04)',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(194, 85, 26, 0.18)',
    },
    '.cm-placeholder': {
      color: '#7c7368',
    },
  },
  { dark: false },
);

const darkTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#141312',
      color: '#efebe4',
    },
    '.cm-content': {
      caretColor: '#e07a3f',
      padding: '28px 32px',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(224, 122, 63, 0.05)',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(224, 122, 63, 0.24)',
    },
    '.cm-placeholder': {
      color: '#82796f',
    },
  },
  { dark: true },
);

const lightHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: '#1c1916', fontWeight: '600' },
  { tag: tags.strong, color: '#1c1916', fontWeight: '600' },
  { tag: tags.emphasis, color: '#5c544b', fontStyle: 'italic' },
  { tag: tags.link, color: '#c2551a', textDecoration: 'underline' },
  { tag: tags.url, color: '#c2551a' },
  { tag: tags.monospace, color: '#5c544b', fontFamily: 'var(--font-mono)' },
  { tag: tags.quote, color: '#5c544b' },
  { tag: tags.meta, color: '#7c7368' },
  { tag: tags.comment, color: '#7c7368' },
]);

const darkHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: '#efebe4', fontWeight: '600' },
  { tag: tags.strong, color: '#efebe4', fontWeight: '600' },
  { tag: tags.emphasis, color: '#c7bfb5', fontStyle: 'italic' },
  { tag: tags.link, color: '#e07a3f', textDecoration: 'underline' },
  { tag: tags.url, color: '#e07a3f' },
  { tag: tags.monospace, color: '#c7bfb5', fontFamily: 'var(--font-mono)' },
  { tag: tags.quote, color: '#a89f94' },
  { tag: tags.meta, color: '#82796f' },
  { tag: tags.comment, color: '#82796f' },
]);

export const CodeMirrorEditor: React.FC<CodeMirrorEditorProps> = ({
  value,
  onChange,
  onCursorChange,
  onImageFiles,
  theme,
  editorRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartmentRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onCursorChangeRef = useRef(onCursorChange);
  const onImageFilesRef = useRef(onImageFiles);
  const isExternalUpdateRef = useRef(false);

  onChangeRef.current = onChange;
  onCursorChangeRef.current = onCursorChange;
  onImageFilesRef.current = onImageFiles;

  useImperativeHandle(
    editorRef,
    () => ({
      applyFormat(action: FormatAction) {
        const view = viewRef.current;
        if (!view) return;

        const { from, to } = view.state.selection.main;
        const selected = view.state.sliceDoc(from, to);

        let insert = '';
        let cursorOffset = 0;

        switch (action) {
          case 'paragraph':
          case 'heading1':
          case 'heading2':
          case 'heading3':
          case 'heading4':
          case 'heading5':
          case 'heading6': {
            const line = view.state.doc.lineAt(from);
            const { text, cursorDelta } = applyBlockHeadingPrefix(line.text, action);
            const nextAnchor = Math.max(line.from, from + cursorDelta);
            view.dispatch({
              changes: { from: line.from, to: line.to, insert: text },
              selection: { anchor: nextAnchor },
            });
            view.focus();
            return;
          }
          case 'bold': {
            const inner = selected || 'bold text';
            insert = `**${inner}**`;
            cursorOffset = selected ? insert.length : 2;
            break;
          }
          case 'italic': {
            const inner = selected || 'italic text';
            insert = `*${inner}*`;
            cursorOffset = selected ? insert.length : 1;
            break;
          }
          case 'underline': {
            const inner = selected || 'underlined text';
            insert = `<u>${inner}</u>`;
            cursorOffset = selected ? insert.length : 3;
            break;
          }
          case 'strikethrough': {
            const inner = selected || 'strikethrough';
            insert = `~~${inner}~~`;
            cursorOffset = selected ? insert.length : 2;
            break;
          }
          case 'list': {
            const line = view.state.doc.lineAt(from);
            view.dispatch({
              changes: { from: line.from, to: line.from, insert: '- ' },
              selection: { anchor: from + 2 },
            });
            view.focus();
            return;
          }
          case 'orderedList': {
            const line = view.state.doc.lineAt(from);
            view.dispatch({
              changes: { from: line.from, to: line.from, insert: '1. ' },
              selection: { anchor: from + 3 },
            });
            view.focus();
            return;
          }
          case 'checklist': {
            const line = view.state.doc.lineAt(from);
            view.dispatch({
              changes: { from: line.from, to: line.from, insert: '- [ ] ' },
              selection: { anchor: from + 6 },
            });
            view.focus();
            return;
          }
          case 'quote': {
            const line = view.state.doc.lineAt(from);
            view.dispatch({
              changes: { from: line.from, to: line.from, insert: '> ' },
              selection: { anchor: from + 2 },
            });
            view.focus();
            return;
          }
          case 'inlineCode': {
            const inner = selected || 'code';
            insert = `\`${inner}\``;
            cursorOffset = selected ? insert.length : 1;
            break;
          }
          case 'codeBlock': {
            const inner = selected || '// code here';
            insert = `\n\`\`\`ts\n${inner}\n\`\`\`\n`;
            cursorOffset = insert.length;
            break;
          }
          case 'table': {
            insert =
              '\n| Column 1 | Column 2 |\n| -------- | :------: |\n| Cell 1   | Cell 2   |\n';
            cursorOffset = insert.length;
            break;
          }
          case 'mermaid': {
            insert =
              '\n```mermaid\ngraph TD\n  A[Start] --> B{Decision}\n  B -->|Yes| C[Finish]\n  B -->|No| D[Alternate]\n```\n';
            cursorOffset = insert.length;
            break;
          }
          case 'hr': {
            insert = '\n---\n';
            cursorOffset = insert.length;
            break;
          }
          case 'link': {
            const inner = selected || 'link text';
            insert = `[${inner}](https://)`;
            cursorOffset = insert.length - 1;
            break;
          }
        }

        view.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + cursorOffset },
        });
        view.focus();
      },
      insertText(text: string) {
        const view = viewRef.current;
        if (!view) return;
        const { from, to } = view.state.selection.main;
        view.dispatch({
          changes: { from, to, insert: text },
          selection: { anchor: from + text.length },
        });
        view.focus();
      },
    }),
    [],
  );

  useEffect(() => {
    if (!containerRef.current) return;

    const themeExt =
      theme === 'dark'
        ? [darkTheme, syntaxHighlighting(darkHighlightStyle)]
        : [lightTheme, syntaxHighlighting(lightHighlightStyle)];

    const state = EditorState.create({
      doc: value,
      extensions: [
        highlightActiveLine(),
        history(),
        markdown(),
        EditorView.lineWrapping,
        cmPlaceholder('Start writing'),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        themeCompartmentRef.current.of(themeExt),
        EditorView.domEventHandlers({
          paste(event) {
            const handler = onImageFilesRef.current;
            if (!handler || !event.clipboardData) return false;
            const imageFiles: File[] = [];
            for (const item of Array.from(event.clipboardData.items)) {
              if (item.kind === 'file' && item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (file) imageFiles.push(file);
              }
            }
            if (imageFiles.length === 0) return false;
            event.preventDefault();
            handler(imageFiles);
            return true;
          },
          drop(event) {
            const handler = onImageFilesRef.current;
            if (!handler || !event.dataTransfer) return false;
            const imageFiles = Array.from(event.dataTransfer.files).filter((f) =>
              f.type.startsWith('image/'),
            );
            if (imageFiles.length === 0) return false;
            event.preventDefault();
            handler(imageFiles);
            return true;
          },
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !isExternalUpdateRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const lineInfo = update.state.doc.lineAt(head);
            onCursorChangeRef.current({
              line: lineInfo.number,
              ch: head - lineInfo.from + 1,
            });
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const themeExt =
      theme === 'dark'
        ? [darkTheme, syntaxHighlighting(darkHighlightStyle)]
        : [lightTheme, syntaxHighlighting(lightHighlightStyle)];
    view.dispatch({
      effects: themeCompartmentRef.current.reconfigure(themeExt),
    });
  }, [theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      isExternalUpdateRef.current = true;
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
      isExternalUpdateRef.current = false;
    }
  }, [value]);

  return <div ref={containerRef} className="h-full w-full overflow-hidden" />;
};
