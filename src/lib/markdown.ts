import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import type { FrontmatterData, JsonValue } from '../shared/db/schema';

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
    const message = err instanceof Error ? err.message : 'Invalid YAML frontmatter';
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
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function sanitizeFilename(title: string): string {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/\.md$/i, '')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${cleaned || 'untitled-document'}.md`;
}

export function downloadMarkdownFile(title: string, rawContent: string): void {
  const parsed = parseFrontmatter(rawContent);
  const contentToExport =
    parsed.hasFrontmatter && !parsed.frontmatterError
      ? rawContent
      : rawContent;

  const blob = new Blob([contentToExport], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = sanitizeFilename(title);
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function createStarterMarkdown(title: string, authorName: string): string {
  const today = new Date().toISOString().slice(0, 10);
  return `---
title: ${title}
author: ${authorName}
date: ${today}
tags:
  - markdown
  - cloudflare-edge
status: draft
---

# ${title}

Welcome to **dotmdeditor** — an edge-first Markdown editor powered by Cloudflare Workers, D1, and TanStack Start.

## Supported Features

- [x] **YAML Frontmatter** metadata parsing & preview
- [x] **GitHub Flavored Markdown** (tables, task lists, strikethrough)
- [x] **Mermaid Diagrams** rendered live in the preview pane
- [x] **LaTeX / KaTeX Math** for inline and block equations
- [x] **Offline Auto-Save** with automatic Cloudflare D1 sync

## Architecture Diagram (Mermaid)

\`\`\`mermaid
flowchart LR
  User["Browser Editor"] --> CF["Cloudflare Workers Edge"]
  CF --> Auth["Better Auth Session"]
  CF --> D1[("Cloudflare D1 DB")]
\`\`\`

## Mathematical Formulas (KaTeX)

Inline math like $E = mc^2$ and block equations:

$$
\\mathcal{L}(\\theta) = -\\frac{1}{N} \\sum_{i=1}^{N} \\left[ y_i \\log(\\hat{y}_i) + (1 - y_i) \\log(1 - \\hat{y}_i) \\right]
$$

## Quick Reference Table

| Shortcut / Mode | Description |
| :--- | :--- |
| **Edit Mode** | Full-width distraction-free CodeMirror editor |
| **Split Mode** | Side-by-side raw Markdown & live preview |
| **Preview Mode** | Clean reading view with rendered diagrams |
`;
}
