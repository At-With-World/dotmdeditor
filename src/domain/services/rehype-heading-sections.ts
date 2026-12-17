import { slugifyHeading } from './markdown.ts';

/**
 * Pure, dependency-free rehype plugin that:
 * 1. Computes deterministic hierarchical outline codes (`A.`, `1.`, `a.`, `1)`, `a)`, `(1)`)
 *    for top-level `h1`–`h6` headings, resetting all deeper counters whenever a
 *    higher-level heading appears (avoiding browser CSS `counter-reset` scoping quirks).
 * 2. Assigns unique, deterministic `id` slugs to headings (disambiguating duplicate
 *    headings with `-2`, `-3`, etc.) so in-page anchor links and heading permalinks
 *    always resolve cleanly.
 * 3. Annotates top-level document blocks with `data-section-level="1".."6"` based on
 *    the most recent preceding heading so section content aligns cleanly with its
 *    parent heading's indentation.
 *
 * Footnotes sections remain document-scoped (not indented under the last heading).
 */

export interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

const HEADING_TAG_REGEX = /^h([1-6])$/i;

function extractHastPlainText(node: HastNode): string {
  if (node.type === 'text' && typeof node.value === 'string') {
    return node.value;
  }
  if (!Array.isArray(node.children)) {
    return '';
  }
  return node.children.map(extractHastPlainText).join('');
}

function allocateUniqueSlug(baseSlug: string, usedIds: Set<string>): string {
  if (!usedIds.has(baseSlug)) {
    usedIds.add(baseSlug);
    return baseSlug;
  }
  let suffix = 2;
  while (usedIds.has(`${baseSlug}-${suffix}`)) {
    suffix += 1;
  }
  const uniqueSlug = `${baseSlug}-${suffix}`;
  usedIds.add(uniqueSlug);
  return uniqueSlug;
}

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

function assignNestedHeadingIds(node: HastNode, usedIds: Set<string>): void {
  if (!Array.isArray(node.children)) {
    return;
  }
  for (const child of node.children) {
    if (!child || child.type !== 'element') {
      continue;
    }
    if (typeof child.tagName === 'string' && HEADING_TAG_REGEX.test(child.tagName)) {
      const existingId = child.properties?.id;
      if (typeof existingId === 'string' && existingId.trim()) {
        usedIds.add(existingId);
      } else {
        const baseSlug = slugifyHeading(extractHastPlainText(child));
        if (baseSlug) {
          child.properties = {
            ...(child.properties ?? {}),
            id: allocateUniqueSlug(baseSlug, usedIds),
          };
        }
      }
      continue;
    }
    assignNestedHeadingIds(child, usedIds);
  }
}

export function applyHeadingSections(tree: HastNode): void {
  if (!Array.isArray(tree.children)) {
    return;
  }

  const counters = [0, 0, 0, 0, 0, 0];
  const usedIds = new Set<string>();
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

      const existingId = child.properties?.id;
      let resolvedId: string | undefined;
      if (typeof existingId === 'string' && existingId.trim()) {
        usedIds.add(existingId);
        resolvedId = existingId;
      } else {
        const baseSlug = slugifyHeading(extractHastPlainText(child));
        if (baseSlug) {
          resolvedId = allocateUniqueSlug(baseSlug, usedIds);
        }
      }

      child.properties = {
        ...(child.properties ?? {}),
        ...(resolvedId ? { id: resolvedId } : {}),
        'data-heading-level': String(level),
        'data-heading-code': formatHeadingCode(level, counters[idx] ?? 1),
      };
      continue;
    }

    if (isFootnotesSection(child)) {
      continue;
    }

    assignNestedHeadingIds(child, usedIds);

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
