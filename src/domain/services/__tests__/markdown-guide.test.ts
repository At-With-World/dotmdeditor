import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GUIDE_CATEGORIES,
  GUIDE_EXAMPLES,
  filterGuideExamples,
  filterGuideShortcuts,
} from '../markdown-guide.ts';

describe('markdown-guide catalog', () => {
  it('covers all five GitHub callout kinds plus standard and nested blockquotes', () => {
    const quotations = filterGuideExamples('quotations', '');
    const allMarkdown = quotations.map((item) => item.markdown).join('\n');

    assert.ok(quotations.length >= 7);
    assert.match(allMarkdown, /\[!NOTE\]/);
    assert.match(allMarkdown, /\[!TIP\]/);
    assert.match(allMarkdown, /\[!IMPORTANT\]/);
    assert.match(allMarkdown, /\[!WARNING\]/);
    assert.match(allMarkdown, /\[!CAUTION\]/);
    assert.match(allMarkdown, /^>> /m);
  });

  it('includes Mermaid diagrams, KaTeX math, advanced markdown, and shortcuts', () => {
    assert.equal(GUIDE_CATEGORIES.length, 5);
    assert.ok(filterGuideExamples('diagrams', '').length >= 3);
    assert.ok(filterGuideExamples('math', '').length >= 3);
    assert.ok(filterGuideExamples('advanced', '').length >= 5);
    assert.ok(filterGuideShortcuts('shortcuts', '').length >= 3);
    assert.equal(filterGuideExamples('shortcuts', '').length, 0);
  });

  it('searches across all categories when query is non-empty', () => {
    const mermaidHits = filterGuideExamples('quotations', 'mermaid');
    assert.ok(mermaidHits.some((item) => item.id === 'mermaid-flowchart'));
    assert.ok(mermaidHits.some((item) => item.id === 'mermaid-titled-sequence'));
    assert.ok(mermaidHits.some((item) => item.category === 'diagrams'));

    const warningHits = filterGuideExamples('math', 'warning');
    assert.ok(warningHits.some((item) => item.id === 'callout-warning'));

    const shortcutHits = filterGuideShortcuts('quotations', 'sidebar');
    assert.equal(shortcutHits.length, 1);
    assert.equal(shortcutHits[0]?.id, 'shortcut-sidebar');

    assert.equal(GUIDE_EXAMPLES.some((item) => item.markdown.includes('<u>')), true);
  });
});
