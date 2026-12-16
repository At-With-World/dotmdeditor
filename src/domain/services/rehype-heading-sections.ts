/**
 * Pure, dependency-free rehype plugin that annotates top-level document blocks
 * with `data-section-level="1".."6"` based on the most recent preceding heading
 * (h1–h6), so section content aligns cleanly with its parent heading's indent.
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

  let currentLevel: number | null = null;

  for (const child of tree.children) {
    if (!child || child.type !== 'element' || typeof child.tagName !== 'string') {
      continue;
    }

    const headingMatch = HEADING_TAG_REGEX.exec(child.tagName);
    if (headingMatch) {
      const level = Number(headingMatch[1]);
      currentLevel = level;
      child.properties = {
        ...(child.properties ?? {}),
        'data-heading-level': String(level),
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
