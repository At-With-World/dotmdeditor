export type GuideCategoryId =
  | 'quotations'
  | 'diagrams'
  | 'math'
  | 'advanced'
  | 'shortcuts';

export interface GuideCategory {
  readonly id: GuideCategoryId;
  readonly label: string;
  readonly description: string;
}

export interface GuideExampleItem {
  readonly id: string;
  readonly category: Exclude<GuideCategoryId, 'shortcuts'>;
  readonly title: string;
  readonly description: string;
  readonly syntaxBadge: string;
  readonly markdown: string;
  readonly keywords: readonly string[];
}

export interface GuideShortcutItem {
  readonly id: string;
  readonly keys: readonly string[];
  readonly label: string;
  readonly description: string;
  readonly keywords: readonly string[];
}

export const GUIDE_CATEGORIES: readonly GuideCategory[] = [
  {
    id: 'quotations',
    label: 'Quotations & Callouts',
    description:
      'Standard blockquotes, nested quotes, and GitHub-style alert callouts supported by the editor.',
  },
  {
    id: 'diagrams',
    label: 'Mermaid Diagrams',
    description:
      'Draw flowcharts, sequence diagrams, ER diagrams, and state machines with zoomable fullscreen preview.',
  },
  {
    id: 'math',
    label: 'Math & KaTeX',
    description:
      'Typeset inline formulas, display equations, matrices, and piecewise functions using LaTeX syntax.',
  },
  {
    id: 'advanced',
    label: 'Advanced Markdown',
    description:
      'YAML frontmatter cards, aligned tables, checklists, footnotes, syntax-highlighted code, underline, and headings.',
  },
  {
    id: 'shortcuts',
    label: 'Shortcuts & Tips',
    description:
      'Keyboard shortcuts and workspace tips for faster writing, offline drafts, and exporting.',
  },
];

export const GUIDE_EXAMPLES: readonly GuideExampleItem[] = [
  // ── Quotations & Callouts ─────────────────────────────────────────────────
  {
    id: 'quote-standard',
    category: 'quotations',
    title: 'Standard Blockquote',
    description:
      'Prefix lines with `>` to highlight citations, excerpts, or editorial remarks.',
    syntaxBadge: '> quote',
    markdown: `> Good writing is clear thinking made visible.\n> — William Wheeler`,
    keywords: ['quote', 'blockquote', 'citation', 'quotation', 'kutipan'],
  },
  {
    id: 'quote-nested',
    category: 'quotations',
    title: 'Nested & Multi-Paragraph Quote',
    description:
      'Use `>>` for nested replies or separate paragraphs with a blank `>` line.',
    syntaxBadge: '>> nested',
    markdown: `> First paragraph of a quoted passage.\n>\n>> Nested reply or deeper quotation level.\n>\n> Back to the outer quote with **bold** and *italic* text.`,
    keywords: ['nested', 'blockquote', 'multi-paragraph', 'reply', 'quotation'],
  },
  {
    id: 'callout-note',
    category: 'quotations',
    title: 'Note Callout',
    description:
      'Highlight neutral supplementary information or context readers should notice.',
    syntaxBadge: '> [!NOTE]',
    markdown: `> [!NOTE]\n> Useful context or background details that help readers understand a topic.`,
    keywords: ['callout', 'admonition', 'alert', 'note', 'info', 'quotation'],
  },
  {
    id: 'callout-tip',
    category: 'quotations',
    title: 'Tip Callout',
    description:
      'Share best practices, shortcuts, or helpful advice in an emerald callout card.',
    syntaxBadge: '> [!TIP]',
    markdown: `> [!TIP]\n> Press **Cmd/Ctrl + S** anytime to save immediately, or let autosave sync in the background.`,
    keywords: ['callout', 'admonition', 'alert', 'tip', 'advice', 'quotation'],
  },
  {
    id: 'callout-important',
    category: 'quotations',
    title: 'Important Callout',
    description:
      'Emphasize key requirements, prerequisites, or must-know decisions.',
    syntaxBadge: '> [!IMPORTANT]',
    markdown: `> [!IMPORTANT]\n> Always run the test suite and typecheck before deploying a new release.`,
    keywords: ['callout', 'admonition', 'alert', 'important', 'key', 'quotation'],
  },
  {
    id: 'callout-warning',
    category: 'quotations',
    title: 'Warning Callout',
    description:
      'Alert readers to breaking changes, caveats, or actions that need attention.',
    syntaxBadge: '> [!WARNING]',
    markdown: `> [!WARNING]\n> Rotating a public share link immediately invalidates the previous URL.`,
    keywords: ['callout', 'admonition', 'alert', 'warning', 'breaking', 'quotation'],
  },
  {
    id: 'callout-caution',
    category: 'quotations',
    title: 'Caution Callout',
    description:
      'Flag high-risk, irreversible, or destructive operations in red.',
    syntaxBadge: '> [!CAUTION]',
    markdown: `> [!CAUTION]\n> Deleting a document permanently removes it and revokes any active share links.`,
    keywords: ['callout', 'admonition', 'alert', 'caution', 'danger', 'quotation'],
  },
  {
    id: 'callout-rich',
    category: 'quotations',
    title: 'Callout with Rich Markdown',
    description:
      'Callouts support lists, inline code, links, and multiple paragraphs inside.',
    syntaxBadge: '> [!TIP] + list',
    markdown: `> [!TIP]\n> Combine callouts with structured markdown:\n> - Inline \`code\` and **emphasis**\n> - Links and nested bullet points\n> - Multiple paragraphs`,
    keywords: ['callout', 'rich', 'list', 'code', 'markdown', 'quotation'],
  },

  // ── Mermaid Diagrams ──────────────────────────────────────────────────────
  {
    id: 'mermaid-flowchart',
    category: 'diagrams',
    title: 'Flowchart',
    description:
      'Wrap Mermaid syntax in a fenced `mermaid` code block. Supports `TD` (top-down) and `LR` (left-right).',
    syntaxBadge: '```mermaid',
    markdown: `\`\`\`mermaid\nflowchart LR\n  A[Write Draft] --> B{Ready?}\n  B -->|Yes| C[Publish & Share]\n  B -->|No| D[Revise]\n  D --> A\n\`\`\``,
    keywords: ['mermaid', 'diagram', 'flowchart', 'graph', 'chart'],
  },
  {
    id: 'mermaid-titled-sequence',
    category: 'diagrams',
    title: 'Titled Sequence Diagram',
    description:
      'Add optional YAML frontmatter (`title:`) inside a Mermaid block to display a clean title bar on the diagram card.',
    syntaxBadge: 'title: ...',
    markdown: `\`\`\`mermaid\n---\ntitle: Document Autosave Flow\n---\nsequenceDiagram\n  participant Editor\n  participant Sync\n  participant D1 as Database\n  Editor->>Sync: Edit text\n  Sync->>D1: Save revision\n  D1-->>Sync: 200 OK\n  Sync-->>Editor: Saved\n\`\`\``,
    keywords: ['mermaid', 'sequence', 'title', 'frontmatter', 'diagram'],
  },
  {
    id: 'mermaid-state',
    category: 'diagrams',
    title: 'State Diagram',
    description:
      'Visualize finite state machines and lifecycle transitions. Click Expand on any rendered diagram to pan & zoom.',
    syntaxBadge: 'stateDiagram-v2',
    markdown: `\`\`\`mermaid\nstateDiagram-v2\n  [*] --> Draft\n  Draft --> Saving: Autosave\n  Saving --> Synced: Success\n  Saving --> Offline: Network lost\n  Offline --> Saving: Reconnected\n\`\`\``,
    keywords: ['mermaid', 'state', 'fsm', 'diagram', 'zoom', 'expand'],
  },
  {
    id: 'mermaid-er',
    category: 'diagrams',
    title: 'Entity-Relationship Diagram',
    description:
      'Model database tables and relationships directly inside technical specs.',
    syntaxBadge: 'erDiagram',
    markdown: `\`\`\`mermaid\nerDiagram\n  FOLDER ||--o{ DOCUMENT : contains\n  DOCUMENT ||--o| SHARE_LINK : exposes\n  USER ||--o{ DOCUMENT : owns\n\`\`\``,
    keywords: ['mermaid', 'er', 'erd', 'database', 'schema', 'diagram'],
  },

  // ── Math & KaTeX ──────────────────────────────────────────────────────────
  {
    id: 'math-inline',
    category: 'math',
    title: 'Inline Math',
    description:
      'Surround an expression with single dollar signs `$ ... $` to render math inline with prose.',
    syntaxBadge: '$...$',
    markdown: `Einstein's mass-energy equivalence $E = mc^2$ and Euler's identity $e^{i\\pi} + 1 = 0$ render inline.`,
    keywords: ['math', 'katex', 'latex', 'inline', 'formula', 'equation'],
  },
  {
    id: 'math-block',
    category: 'math',
    title: 'Display / Block Equations',
    description:
      'Use double dollar signs `$$ ... $$` on separate lines for centered display equations.',
    syntaxBadge: '$$...$$',
    markdown: `$$\nx = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}\n$$\n\n$$\n\\sum_{i=1}^{n} i = \\frac{n(n + 1)}{2}\n$$`,
    keywords: ['math', 'katex', 'latex', 'block', 'display', 'fraction', 'sum'],
  },
  {
    id: 'math-matrix',
    category: 'math',
    title: 'Matrices & Piecewise Functions',
    description:
      'Use standard LaTeX environments like `pmatrix` and `cases` for linear algebra and definitions.',
    syntaxBadge: '\\begin{pmatrix}',
    markdown: `$$\nA = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}, \\quad\nf(x) = \\begin{cases} x^2 & \\text{if } x \\ge 0 \\\\ -x & \\text{if } x < 0 \\end{cases}\n$$`,
    keywords: ['math', 'katex', 'matrix', 'cases', 'piecewise', 'algebra'],
  },

  // ── Advanced Markdown ─────────────────────────────────────────────────────
  {
    id: 'adv-frontmatter',
    category: 'advanced',
    title: 'YAML Frontmatter Metadata',
    description:
      'Start a note with `---` YAML frontmatter to render a structured metadata card with tags at the top of the preview.',
    syntaxBadge: '--- yaml ---',
    markdown: `---\nauthor: Editorial Team\nstatus: published\ntags:\n  - guide\n  - markdown\n---\n\nDocument body starts right below the metadata card.`,
    keywords: ['frontmatter', 'yaml', 'metadata', 'tags', 'properties'],
  },
  {
    id: 'adv-tables',
    category: 'advanced',
    title: 'Tables & Column Alignment',
    description:
      'Use `:---` (left), `:---:` (center), and `---:` (right) in the header separator row to control alignment.',
    syntaxBadge: '| Col |',
    markdown: `| Feature | Syntax | Alignment |\n| :--- | :---: | ---: |\n| Callouts | \`> [!NOTE]\` | Supported |\n| Math | \`$x^2$\` | Supported |\n| Diagrams | \`mermaid\` | Supported |`,
    keywords: ['table', 'gfm', 'alignment', 'columns', 'grid'],
  },
  {
    id: 'adv-checklists',
    category: 'advanced',
    title: 'Task Lists & Checklists',
    description:
      'Track action items with `- [ ]` for open tasks and `- [x]` for completed items.',
    syntaxBadge: '- [x]',
    markdown: `- [x] Draft technical specification\n- [x] Add architecture Mermaid diagram\n- [ ] Review with team and share link`,
    keywords: ['checklist', 'task', 'todo', 'checkbox', 'gfm'],
  },
  {
    id: 'adv-inline-formatting',
    category: 'advanced',
    title: 'Inline Formatting & Underline',
    description:
      'Supports bold, italic, strikethrough, inline code, and XSS-safe `<u>underline</u>` tags.',
    syntaxBadge: '<u>underline</u>',
    markdown: `Mix **bold**, *italic*, <u>underlined</u>, ~~strikethrough~~, and \`inlineCode()\` in a single line.`,
    keywords: ['bold', 'italic', 'underline', 'strikethrough', 'code', 'inline'],
  },
  {
    id: 'adv-code-blocks',
    category: 'advanced',
    title: 'Syntax-Highlighted Code Blocks',
    description:
      'Specify a language after triple backticks (`ts`, `py`, `sql`, `bash`, `go`, `rust`, `json`, `html`, `css`, `yaml`) for highlighting and a copy button.',
    syntaxBadge: '```ts',
    markdown: `\`\`\`ts\nexport function greet(name: string): string {\n  return \`Hello, \${name}!\`;\n}\n\`\`\``,
    keywords: ['code', 'syntax', 'highlight', 'fenced', 'copy', 'typescript'],
  },
  {
    id: 'adv-footnotes',
    category: 'advanced',
    title: 'Footnotes',
    description:
      'Reference notes inline with `[^1]` and define them below with `[^1]: ...`.',
    syntaxBadge: '[^1]',
    markdown: `Markdown keeps prose readable while supporting academic footnotes[^1].\n\n[^1]: Footnotes automatically link back and forth in Read and Split views.`,
    keywords: ['footnote', 'reference', 'citation', 'gfm'],
  },
  {
    id: 'adv-headings',
    category: 'advanced',
    title: 'Hierarchical Headings (H1–H6)',
    description:
      'Use `#` through `######` to organize sections with automatic editorial hierarchy and anchor slugs.',
    syntaxBadge: '# – ######',
    markdown: `## Section Heading\n\nContent beneath a heading aligns cleanly with its section.\n\n### Subsection Heading\n\nUse the toolbar **Text style** menu to switch heading levels quickly.`,
    keywords: ['heading', 'h1', 'h2', 'h3', 'section', 'outline'],
  },
];

export const GUIDE_SHORTCUTS: readonly GuideShortcutItem[] = [
  {
    id: 'shortcut-save',
    keys: ['⌘ / Ctrl', 'S'],
    label: 'Save note manually',
    description: 'Immediately syncs your current note to the server (autosave also runs automatically).',
    keywords: ['save', 'sync', 'shortcut'],
  },
  {
    id: 'shortcut-sidebar',
    keys: ['⌘ / Ctrl', '\\'],
    label: 'Toggle sidebar',
    description: 'Show or hide the folder and document navigation sidebar.',
    keywords: ['sidebar', 'toggle', 'navigation', 'shortcut'],
  },
  {
    id: 'shortcut-help',
    keys: ['⌘ / Ctrl', '/'],
    label: 'Toggle Markdown Guide',
    description: 'Open or close this syntax reference and tutorial panel from anywhere in the editor.',
    keywords: ['help', 'guide', 'panduan', 'tutorial', 'shortcut'],
  },
  {
    id: 'shortcut-mermaid-zoom',
    keys: ['+', '-', '0', 'Esc'],
    label: 'Diagram lightbox controls',
    description: 'When a Mermaid diagram is expanded, zoom in/out, reset view, drag to pan, or press Esc to close.',
    keywords: ['mermaid', 'diagram', 'zoom', 'pan', 'fullscreen'],
  },
  {
    id: 'shortcut-image-upload',
    keys: ['Paste / Drop'],
    label: 'Upload images directly',
    description: 'Paste screenshots or drag image files (up to 1 MB) straight into the editor to upload and embed.',
    keywords: ['image', 'upload', 'paste', 'drag', 'drop'],
  },
];

export function filterGuideExamples(
  activeCategory: GuideCategoryId,
  rawQuery: string,
): readonly GuideExampleItem[] {
  const query = rawQuery.trim().toLowerCase();
  if (query.length > 0) {
    return GUIDE_EXAMPLES.filter((item) => {
      const haystack = [
        item.title,
        item.description,
        item.syntaxBadge,
        item.markdown,
        ...item.keywords,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }

  if (activeCategory === 'shortcuts') {
    return [];
  }

  return GUIDE_EXAMPLES.filter((item) => item.category === activeCategory);
}

export function filterGuideShortcuts(
  activeCategory: GuideCategoryId,
  rawQuery: string,
): readonly GuideShortcutItem[] {
  const query = rawQuery.trim().toLowerCase();
  if (query.length > 0) {
    return GUIDE_SHORTCUTS.filter((item) => {
      const haystack = [
        item.label,
        item.description,
        ...item.keys,
        ...item.keywords,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }

  return activeCategory === 'shortcuts' ? GUIDE_SHORTCUTS : [];
}
