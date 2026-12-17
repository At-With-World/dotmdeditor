import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import type { FrontmatterData, JsonValue } from '../entities/document';

export interface ParsedMarkdown {
  readonly frontmatter: FrontmatterData;
  readonly bodyContent: string;
  readonly hasFrontmatter: boolean;
  readonly frontmatterError: string | null;
}

function toJsonValue(value: unknown): JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => toJsonValue(item));
  }
  if (typeof value === 'object') {
    const result: Record<string, JsonValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
        continue;
      }
      if (v !== undefined) {
        result[k] = toJsonValue(v);
      }
    }
    return result;
  }
  return String(value);
}

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

export function parseFrontmatter(rawContent: string): ParsedMarkdown {
  const match = FRONTMATTER_REGEX.exec(rawContent);
  if (!match) {
    return {
      frontmatter: {},
      bodyContent: rawContent,
      hasFrontmatter: false,
      frontmatterError: null,
    };
  }

  const yamlBlock = match[1] ?? '';
  const bodyContent = rawContent.slice(match[0].length);

  try {
    const parsed: unknown = parseYaml(yamlBlock);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const normalized = toJsonValue(parsed);
      return {
        frontmatter:
          normalized !== null &&
          typeof normalized === 'object' &&
          !Array.isArray(normalized)
            ? normalized
            : {},
        bodyContent,
        hasFrontmatter: true,
        frontmatterError: null,
      };
    }
    return {
      frontmatter: {},
      bodyContent,
      hasFrontmatter: true,
      frontmatterError: null,
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Check the formatting of your note details.';
    return {
      frontmatter: {},
      bodyContent,
      hasFrontmatter: true,
      frontmatterError: message,
    };
  }
}

export function serializeMarkdown(
  frontmatter: FrontmatterData,
  bodyContent: string,
): string {
  const keys = Object.keys(frontmatter);
  if (keys.length === 0) {
    return bodyContent;
  }
  const yamlStr = stringifyYaml(frontmatter).trimEnd();
  return `---\n${yamlStr}\n---\n\n${bodyContent.replace(/^\r?\n+/, '')}`;
}

export function countWords(text: string): number {
  const parsed = parseFrontmatter(text);
  const trimmed = parsed.bodyContent.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function estimateReadingMinutes(wordCount: number): number {
  if (wordCount === 0) return 0;
  return Math.max(1, Math.ceil(wordCount / 200));
}

export function extractPlainExcerpt(rawContent: string, maxLength = 140): string {
  const { bodyContent } = parseFrontmatter(rawContent);
  const cleaned = bodyContent
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*>\s+/gm, '')
    .replace(/(\*\*|__|\*|_)(.*?)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trimEnd()}...`;
}

export function formatRelativeTime(isoDate: string, nowMs: number = Date.now()): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const diffSeconds = Math.floor((nowMs - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} min ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? '1 hour ago' : `${diffHours} hours ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;

  const nowYear = new Date(nowMs).getFullYear();
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== nowYear ? 'numeric' : undefined,
  });
}

export function sanitizeFilename(title: string, extension = 'md'): string {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/\.(md|pdf)$/i, '')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${cleaned || 'untitled-note'}.${extension}`;
}

export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function resolveHeadingAnchorTarget(href: string | undefined): string | null {
  if (typeof href !== 'string' || !href.startsWith('#') || href.length <= 1) {
    return null;
  }
  const rawFragment = href.slice(1);
  try {
    return decodeURIComponent(rawFragment);
  } catch {
    return rawFragment;
  }
}

export interface ParsedMermaidChart {
  readonly title: string | null;
  readonly chartBody: string;
}

/**
 * Extracts an optional YAML frontmatter `title:` from a Mermaid diagram block
 * so the UI can render it cleanly in the diagram card header without duplicating
 * it inside the SVG, while preserving any other Mermaid frontmatter config keys.
 */
export function parseMermaidFrontmatter(chart: string): ParsedMermaidChart {
  const trimmed = chart.trim();
  const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(
    trimmed,
  );
  if (!match) {
    return { title: null, chartBody: trimmed };
  }

  const frontmatterBlock = match[1] ?? '';
  const body = (match[2] ?? '').trim();
  const lines = frontmatterBlock.split(/\r?\n/);

  let title: string | null = null;
  const remainingLines: string[] = [];

  for (const line of lines) {
    const titleMatch = /^[ \t]*title[ \t]*:[ \t]*(.+?)[ \t]*$/.exec(line);
    if (titleMatch && title === null) {
      let rawValue = (titleMatch[1] ?? '').trim();
      if (
        (rawValue.startsWith('"') && rawValue.endsWith('"')) ||
        (rawValue.startsWith("'") && rawValue.endsWith("'"))
      ) {
        rawValue = rawValue.slice(1, -1).trim();
      }
      if (rawValue.length > 0) {
        title = rawValue;
        continue;
      }
    }
    remainingLines.push(line);
  }

  if (title === null) {
    return { title: null, chartBody: trimmed };
  }

  const hasOtherFrontmatter = remainingLines.some((line) => line.trim().length > 0);
  const chartBody = hasOtherFrontmatter
    ? `---\n${remainingLines.join('\n')}\n---\n${body}`
    : body;

  return { title, chartBody };
}

export type BlockTextStyle =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'heading4'
  | 'heading5'
  | 'heading6';

const BLOCK_STYLE_PREFIX: Record<BlockTextStyle, string> = {
  paragraph: '',
  heading1: '# ',
  heading2: '## ',
  heading3: '### ',
  heading4: '#### ',
  heading5: '##### ',
  heading6: '###### ',
};

export function applyBlockHeadingPrefix(
  lineText: string,
  style: BlockTextStyle,
): { readonly text: string; readonly cursorDelta: number } {
  const existingMatch = /^(#{1,6}\s+)/.exec(lineText);
  const existingPrefix = existingMatch?.[1] ?? '';
  const nextPrefix = BLOCK_STYLE_PREFIX[style];
  const rest = lineText.slice(existingPrefix.length);
  return {
    text: `${nextPrefix}${rest}`,
    cursorDelta: nextPrefix.length - existingPrefix.length,
  };
}

export function createStarterMarkdown(
  title: string,
  authorName: string,
  todayIsoDate: string = new Date().toISOString().slice(0, 10),
): string {
  return `---
author: ${authorName}
date: ${todayIsoDate}
status: draft
---

# ${title}

Start typing. Changes save automatically as you write, even if you go offline.

## Quick tips

- [x] Rename this note in the top bar
- [ ] Use the toolbar for headings, lists, checklists, quotes, and links
- [ ] Switch between Write, Split, and Read views in the upper right
- [ ] Press Cmd/Ctrl+S to save manually, or Cmd/Ctrl+\\ to toggle the sidebar

> Blockquotes, tables, math, and Mermaid diagrams render in Split and Read views.
`;
}
