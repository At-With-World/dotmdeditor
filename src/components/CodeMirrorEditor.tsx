import React, { useEffect, useRef } from 'react';
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  placeholder as cmPlaceholder,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import {
  defaultHighlightStyle,
  syntaxHighlighting,
  HighlightStyle,
} from '@codemirror/language';
import { tags } from '@lezer/highlight';
import type { CursorPosition, ThemeMode } from '../shared/types';

interface CodeMirrorEditorProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onCursorChange: (pos: CursorPosition) => void;
  readonly theme: ThemeMode;
}

const lightTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#ffffff',
      color: '#0f172a',
    },
    '.cm-content': {
      caretColor: '#f48120',
      padding: '16px 0',
    },
    '.cm-gutters': {
      backgroundColor: '#f8fafc',
      color: '#94a3b8',
      borderRight: '1px solid #e2e8f0',
      paddingRight: '8px',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#f1f5f9',
      color: '#0f172a',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(244, 129, 32, 0.05)',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(244, 129, 32, 0.22)',
    },
  },
  { dark: false },
);

const darkTheme = EditorView.theme(
  {
    '&': {
      backgroundColor: '#090d16',
      color: '#f8fafc',
    },
    '.cm-content': {
      caretColor: '#f48120',
      padding: '16px 0',
    },
    '.cm-gutters': {
      backgroundColor: '#0f172a',
      color: '#64748b',
      borderRight: '1px solid #1e293b',
      paddingRight: '8px',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#1e293b',
      color: '#f8fafc',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(244, 129, 32, 0.08)',
    },
    '&.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'rgba(244, 129, 32, 0.28)',
    },
  },
  { dark: true },
);

const darkHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: '#f48120', fontWeight: '700' },
  { tag: tags.strong, color: '#f8fafc', fontWeight: '700' },
  { tag: tags.emphasis, color: '#cbd5e1', fontStyle: 'italic' },
  { tag: tags.link, color: '#38bdf8', textDecoration: 'underline' },
  { tag: tags.url, color: '#38bdf8' },
  { tag: tags.monospace, color: '#34d399' },
  { tag: tags.quote, color: '#94a3b8', fontStyle: 'italic' },
  { tag: tags.meta, color: '#94a3b8' },
  { tag: tags.comment, color: '#64748b' },
]);

export const CodeMirrorEditor: React.FC<CodeMirrorEditorProps> = ({
  value,
  onChange,
  onCursorChange,
  theme,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartmentRef = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onCursorChangeRef = useRef(onCursorChange);
  const isExternalUpdateRef = useRef(false);

  onChangeRef.current = onChange;
  onCursorChangeRef.current = onCursorChange;

  useEffect(() => {
    if (!containerRef.current) return;

    const themeExt =
      theme === 'dark'
        ? [darkTheme, syntaxHighlighting(darkHighlightStyle)]
        : [lightTheme, syntaxHighlighting(defaultHighlightStyle, { fallback: true })];

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        markdown(),
        EditorView.lineWrapping,
        cmPlaceholder('Write Markdown with YAML frontmatter, Mermaid diagrams, or KaTeX math...'),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        themeCompartmentRef.current.of(themeExt),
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
        : [lightTheme, syntaxHighlighting(defaultHighlightStyle, { fallback: true })];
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
