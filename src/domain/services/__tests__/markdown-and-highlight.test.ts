import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeCode } from '../code-highlight.ts';
import { sanitizeFilename, slugifyHeading } from '../markdown.ts';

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
});
