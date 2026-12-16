/**
 * Minimal, XSS-safe remark plugin that turns `<u>...</u>` inline HTML tags
 * into real `<u>` elements without enabling arbitrary raw HTML parsing.
 * Code blocks and inline code are never touched because micromark only emits
 * `{ type: 'html' }` nodes outside code spans/blocks.
 */

export interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
  data?: {
    hName?: string;
    hProperties?: Record<string, unknown>;
  };
}

const OPEN_U_REGEX = /^<u\s*>$/i;
const CLOSE_U_REGEX = /^<\/u\s*>$/i;

function transformChildren(children: MdastNode[]): MdastNode[] {
  const result: MdastNode[] = [];
  let i = 0;

  while (i < children.length) {
    const node = children[i];
    if (!node) {
      i += 1;
      continue;
    }

    if (node.type === 'html' && typeof node.value === 'string' && OPEN_U_REGEX.test(node.value.trim())) {
      // Find matching closing </u> at the same sibling level
      let closeIdx = -1;
      let depth = 1;
      for (let j = i + 1; j < children.length; j += 1) {
        const candidate = children[j];
        if (candidate?.type === 'html' && typeof candidate.value === 'string') {
          const trimmed = candidate.value.trim();
          if (OPEN_U_REGEX.test(trimmed)) {
            depth += 1;
          } else if (CLOSE_U_REGEX.test(trimmed)) {
            depth -= 1;
            if (depth === 0) {
              closeIdx = j;
              break;
            }
          }
        }
      }

      if (closeIdx !== -1) {
        const inner = transformChildren(children.slice(i + 1, closeIdx));
        result.push({
          type: 'underline',
          children: inner,
          data: { hName: 'u' },
        });
        i = closeIdx + 1;
        continue;
      }
    }

    if (Array.isArray(node.children)) {
      result.push({
        ...node,
        children: transformChildren(node.children),
      });
    } else {
      result.push(node);
    }

    i += 1;
  }

  return result;
}

export function remarkUnderline() {
  return (tree: MdastNode) => {
    if (Array.isArray(tree.children)) {
      tree.children = transformChildren(tree.children);
    }
  };
}
