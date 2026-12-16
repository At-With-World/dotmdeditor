/**
 * Pure, dependency-free rehype plugin that:
 * 1. Computes deterministic hierarchical outline codes (`A.`, `1.`, `a.`, `1)`, `a)`, `(1)`)
 *    for top-level `h1`–`h6` headings, resetting all deeper counters whenever a
 *    higher-level heading appears (avoiding browser CSS `counter-reset` scoping quirks).
 * 2. Annotates top-level document blocks with `data-section-level="1".."6"` based on
 *    the most recent preceding heading so section content aligns cleanly with its
 *    parent heading's indentation.
 *
 * Footnotes sections remain document-scoped (not indented under the last heading).
 */

export interface HastNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const HEADING_TAG_REGEX = /^h([1-6])$/i;

function formatAlpha(num: number, uppercase: boolean): string {
  let n = num;
  let result = '';
  const baseCode = uppercase ? 65 : 97;
  while (n > 0) {
    n -= 1;
    result = String.fromCharCode(baseCode + (n % 26)) + result;
    n = Math.floor(n / 26);
  }
  return result;
}

export function formatHeadingCode(level: number, count: number): string {
  switch (level) {
    case 1:
      return `${formatAlpha(count, true)}.`;
    case 2:
      return `${count}.`;
    case 3:
      return `${formatAlpha(count, false)}.`;
    case 4:
      return `${count})`;
    case 5:
      return `${formatAlpha(count, false)})`;
    case 6:
      return `(${count})`;
    default:
      return '';
  }
}

function isFootnotesSection(node: HastNode): boolean {
  const props = node.properties;
  if (!props) return false;
  if ('dataFootnotes' in props || 'data-footnotes' in props) {
    return true;
  }
  const className = props.className;
  if (Array.isArray(className)) {
    return className.includes('footnotes');
  }
  if (typeof className === 'string') {
    return className.split(/\s+/).includes('footnotes');
  }
  return false;
}

export function applyHeadingSections(tree: HastNode): void {
  if (!Array.isArray(tree.children)) {
    return;
  }

  const counters = [0, 0, 0, 0, 0, 0];
  let currentLevel: number | null = null;

  for (const child of tree.children) {
    if (!child || child.type !== 'element' || typeof child.tagName !== 'string') {
      continue;
    }

    const headingMatch = HEADING_TAG_REGEX.exec(child.tagName);
    if (headingMatch) {
      const level = Number(headingMatch[1]);
      currentLevel = level;
      const idx = level - 1;
      counters[idx] = (counters[idx] ?? 0) + 1;
      for (let i = level; i < counters.length; i += 1) {
        counters[i] = 0;
      }

      child.properties = {
        ...(child.properties ?? {}),
        'data-heading-level': String(level),
        'data-heading-code': formatHeadingCode(level, counters[idx] ?? 1),
      };
      continue;
    }

    if (isFootnotesSection(child)) {
      continue;
    }

    if (currentLevel !== null) {
      child.properties = {
        ...(child.properties ?? {}),
        'data-section-level': String(currentLevel),
      };
    }
  }
}

export function rehypeHeadingSections() {
  return (tree: HastNode) => {
    applyHeadingSections(tree);
  };
}
