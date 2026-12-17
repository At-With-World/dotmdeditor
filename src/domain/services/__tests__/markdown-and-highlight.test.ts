import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeCode } from '../code-highlight.ts';
import {
  applyBlockHeadingPrefix,
  parseMermaidFrontmatter,
  resolveHeadingAnchorTarget,
  sanitizeFilename,
  slugifyHeading,
} from '../markdown.ts';
import { remarkUnderline, type MdastNode } from '../remark-underline.ts';
import {
  rehypeHeadingSections,
  type HastNode,
} from '../rehype-heading-sections.ts';

describe('markdown & code-highlight domain services', () => {
  it('tokenizes JavaScript code while preserving exact source text', () => {
    const source = `let message = 'Hello world';\nalert(message); // greet`;
    const tokens = tokenizeCode(source, 'js');

    assert.equal(tokens.map((t) => t.value).join(''), source);
    assert.ok(tokens.some((t) => t.type === 'keyword' && t.value === 'let'));
    assert.ok(tokens.some((t) => t.type === 'string' && t.value === "'Hello world'"));
    assert.ok(tokens.some((t) => t.type === 'function' && t.value === 'alert'));
    assert.ok(tokens.some((t) => t.type === 'comment' && t.value === '// greet'));
  });

  it('tokenizes JSON keys vs string values and HTML tags/attributes losslessly', () => {
    const json = '{"name": "dotmdeditor", "count": 42, "active": true}';
    const jsonTokens = tokenizeCode(json, 'json');
    assert.equal(jsonTokens.map((t) => t.value).join(''), json);
    assert.ok(jsonTokens.some((t) => t.type === 'property' && t.value === '"name"'));
    assert.ok(jsonTokens.some((t) => t.type === 'string' && t.value === '"dotmdeditor"'));
    assert.ok(jsonTokens.some((t) => t.type === 'number' && t.value === '42'));
    assert.ok(jsonTokens.some((t) => t.type === 'boolean' && t.value === 'true'));

    const html = '<a href="https://example.com">Link</a>';
    const htmlTokens = tokenizeCode(html, 'html');
    assert.equal(htmlTokens.map((t) => t.value).join(''), html);
    assert.ok(htmlTokens.some((t) => t.type === 'tag' && t.value === '<a'));
    assert.ok(htmlTokens.some((t) => t.type === 'attr' && t.value === 'href'));
  });

  it('generates clean heading slugs and sanitized .md / .pdf filenames', () => {
    assert.equal(slugifyHeading('Markdown syntax guide'), 'markdown-syntax-guide');
    assert.equal(slugifyHeading('Blocks of code & Mermaid!'), 'blocks-of-code-mermaid');
    assert.equal(sanitizeFilename('My Report.md'), 'my-report.md');
    assert.equal(sanitizeFilename('My Report.pdf', 'pdf'), 'my-report.pdf');
    assert.equal(sanitizeFilename('   ', 'pdf'), 'untitled-note.pdf');
  });

  it('applies and replaces Heading 1–6 and Paragraph prefixes cleanly', () => {
    assert.deepEqual(applyBlockHeadingPrefix('Hello world', 'heading1'), {
      text: '# Hello world',
      cursorDelta: 2,
    });
    assert.deepEqual(applyBlockHeadingPrefix('# Hello world', 'heading6'), {
      text: '###### Hello world',
      cursorDelta: 5,
    });
    assert.deepEqual(applyBlockHeadingPrefix('### Section', 'heading2'), {
      text: '## Section',
      cursorDelta: -1,
    });
    assert.deepEqual(applyBlockHeadingPrefix('#### Sub', 'paragraph'), {
      text: 'Sub',
      cursorDelta: -5,
    });
    assert.deepEqual(applyBlockHeadingPrefix('Plain paragraph', 'paragraph'), {
      text: 'Plain paragraph',
      cursorDelta: 0,
    });
  });

  it('transforms <u>...</u> into safe underline mdast nodes without touching other HTML', () => {
    const tree: MdastNode = {
      type: 'root',
      children: [
        {
          type: 'paragraph',
          children: [
            { type: 'text', value: 'Hello ' },
            { type: 'html', value: '<u>' },
            { type: 'text', value: 'world' },
            { type: 'html', value: '</u>' },
            { type: 'html', value: '<script>' },
            { type: 'text', value: 'x' },
            { type: 'html', value: '</script>' },
          ],
        },
      ],
    };

    remarkUnderline()(tree);
    const pChildren = tree.children?.[0]?.children ?? [];
    assert.equal(pChildren[0]?.type, 'text');
    assert.equal(pChildren[1]?.type, 'underline');
    assert.equal(pChildren[1]?.data?.hName, 'u');
    assert.equal(pChildren[1]?.children?.[0]?.value, 'world');
    // Unrelated HTML tags remain untouched as raw html nodes (escaped by react-markdown)
    assert.equal(pChildren[2]?.type, 'html');
    assert.equal(pChildren[2]?.value, '<script>');
  });

  it('annotates top-level blocks with active heading section levels and skips footnotes', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        { type: 'element', tagName: 'p', properties: {} },
        { type: 'element', tagName: 'h2', properties: {} },
        { type: 'element', tagName: 'p', properties: {} },
        { type: 'element', tagName: 'h4', properties: {} },
        { type: 'element', tagName: 'pre', properties: {} },
        { type: 'element', tagName: 'h1', properties: {} },
        { type: 'element', tagName: 'ul', properties: {} },
        {
          type: 'element',
          tagName: 'section',
          properties: { dataFootnotes: true, className: ['footnotes'] },
        },
      ],
    };

    rehypeHeadingSections()(tree);
    const children = tree.children ?? [];

    // Paragraph before any heading has no section level
    assert.equal(children[0]?.properties?.['data-section-level'], undefined);
    // H2 heading gets data-heading-level="2", following <p> gets data-section-level="2"
    assert.equal(children[1]?.properties?.['data-heading-level'], '2');
    assert.equal(children[1]?.properties?.['data-section-level'], undefined);
    assert.equal(children[2]?.properties?.['data-section-level'], '2');
    // H4 heading + <pre> block
    assert.equal(children[3]?.properties?.['data-heading-level'], '4');
    assert.equal(children[4]?.properties?.['data-section-level'], '4');
    // Stepping back up to H1 resets active section level to "1"
    assert.equal(children[5]?.properties?.['data-heading-level'], '1');
    assert.equal(children[6]?.properties?.['data-section-level'], '1');
    // Document footnotes stay unindented
    assert.equal(children[7]?.properties?.['data-section-level'], undefined);
  });

  it('computes hierarchical heading codes and resets deeper levels when parent heading advances', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        { type: 'element', tagName: 'h1', properties: {} }, // A.
        { type: 'element', tagName: 'h2', properties: {} }, // 1.
        { type: 'element', tagName: 'h2', properties: {} }, // 2. Permohonan
        { type: 'element', tagName: 'h3', properties: {} }, // a. Role Impor
        { type: 'element', tagName: 'h3', properties: {} }, // b. Role Ekspor
        { type: 'element', tagName: 'h2', properties: {} }, // 3. Persyaratan
        { type: 'element', tagName: 'h3', properties: {} }, // a. Data Barang (must reset!)
        { type: 'element', tagName: 'h4', properties: {} }, // 1)
        { type: 'element', tagName: 'h5', properties: {} }, // a)
        { type: 'element', tagName: 'h6', properties: {} }, // (1)
        { type: 'element', tagName: 'h1', properties: {} }, // B.
        { type: 'element', tagName: 'h2', properties: {} }, // 1. (must reset!)
      ],
    };

    rehypeHeadingSections()(tree);
    const codes = (tree.children ?? []).map(
      (node) => node.properties?.['data-heading-code'],
    );
    assert.deepEqual(codes, [
      'A.',
      '1.',
      '2.',
      'a.',
      'b.',
      '3.',
      'a.',
      '1)',
      'a)',
      '(1)',
      'B.',
      '1.',
    ]);
  });

  it('extracts Mermaid frontmatter title while preserving other config keys', () => {
    const simple = `---\ntitle: Alur Permohonan Perizinan Impor\n---\nflowchart LR\n  A --> B`;
    assert.deepEqual(parseMermaidFrontmatter(simple), {
      title: 'Alur Permohonan Perizinan Impor',
      chartBody: 'flowchart LR\n  A --> B',
    });

    const quotedWithConfig = `---\ntitle: "Alur: Impor & Ekspor"\nconfig:\n  layout: elk\n---\nflowchart LR\n  A --> B`;
    assert.deepEqual(parseMermaidFrontmatter(quotedWithConfig), {
      title: 'Alur: Impor & Ekspor',
      chartBody: '---\nconfig:\n  layout: elk\n---\nflowchart LR\n  A --> B',
    });

    const noTitle = `flowchart LR\n  A --> B`;
    assert.deepEqual(parseMermaidFrontmatter(noTitle), {
      title: null,
      chartBody: 'flowchart LR\n  A --> B',
    });
  });

  it('resolves in-page heading anchor targets safely', () => {
    assert.equal(resolveHeadingAnchorTarget('#quick-tips'), 'quick-tips');
    assert.equal(resolveHeadingAnchorTarget('#Bagian%20Satu'), 'Bagian Satu');
    assert.equal(resolveHeadingAnchorTarget('#%E0%A4%A'), '%E0%A4%A');
    assert.equal(resolveHeadingAnchorTarget('#'), null);
    assert.equal(resolveHeadingAnchorTarget('https://example.com#section'), null);
    assert.equal(resolveHeadingAnchorTarget('/editor/123'), null);
    assert.equal(resolveHeadingAnchorTarget(undefined), null);
  });

  it('assigns unique deterministic heading IDs across duplicate and nested headings', () => {
    const tree: HastNode = {
      type: 'root',
      children: [
        {
          type: 'element',
          tagName: 'h1',
          properties: {},
          children: [{ type: 'text', value: 'Overview' }],
        },
        {
          type: 'element',
          tagName: 'h2',
          properties: {},
          children: [
            { type: 'text', value: 'Quick ' },
            {
              type: 'element',
              tagName: 'code',
              properties: {},
              children: [{ type: 'text', value: 'Tips' }],
            },
          ],
        },
        {
          type: 'element',
          tagName: 'h2',
          properties: {},
          children: [{ type: 'text', value: 'Notes' }],
        },
        {
          type: 'element',
          tagName: 'h3',
          properties: {},
          children: [{ type: 'text', value: 'Notes 2' }],
        },
        {
          type: 'element',
          tagName: 'h3',
          properties: {},
          children: [{ type: 'text', value: 'Notes' }],
        },
        {
          type: 'element',
          tagName: 'blockquote',
          properties: {},
          children: [
            {
              type: 'element',
              tagName: 'h4',
              properties: {},
              children: [{ type: 'text', value: 'Notes' }],
            },
          ],
        },
      ],
    };

    rehypeHeadingSections()(tree);
    const children = tree.children ?? [];
    assert.equal(children[0]?.properties?.id, 'overview');
    assert.equal(children[1]?.properties?.id, 'quick-tips');
    assert.equal(children[2]?.properties?.id, 'notes');
    assert.equal(children[3]?.properties?.id, 'notes-2');
    // Skips `notes-2` because it is already taken
    assert.equal(children[4]?.properties?.id, 'notes-3');
    // Nested heading inside blockquote also gets a unique ID
    assert.equal(children[5]?.children?.[0]?.properties?.id, 'notes-4');
  });
});
