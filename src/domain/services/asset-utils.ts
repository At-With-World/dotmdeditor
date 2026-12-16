export const MAX_IMAGE_ASSET_BYTES = 1 * 1024 * 1024; // 1 MB
export const MAX_IMPORT_ASSETS = 500;

const IMAGE_EXTENSION_TO_MIME: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
};

const MIME_TO_EXTENSION: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
};

export const ASSET_KEY_PATTERN = /^[a-f0-9-]{32,64}\.[a-z0-9]{2,5}$/;
export const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

export function getFileExtension(filename: string): string {
  const baseName = filename.split('/').pop() ?? filename;
  const dotIdx = baseName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === baseName.length - 1) return '';
  return baseName.slice(dotIdx + 1).toLowerCase();
}

export function getImageMimeType(filename: string): string | null {
  const ext = getFileExtension(filename);
  return IMAGE_EXTENSION_TO_MIME[ext] ?? null;
}

export function isImageFilename(filename: string): boolean {
  return getImageMimeType(filename) !== null;
}

export function isSupportedImageMimeType(mimeType: string): boolean {
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  return normalized in MIME_TO_EXTENSION;
}

export function getExtensionForMimeType(mimeType: string, fallbackFilename = ''): string | null {
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (normalized in MIME_TO_EXTENSION) {
    return MIME_TO_EXTENSION[normalized] ?? null;
  }
  const fallbackExt = getFileExtension(fallbackFilename);
  return fallbackExt in IMAGE_EXTENSION_TO_MIME ? fallbackExt : null;
}

export function extractAltTextFromFilename(filename: string): string {
  const baseName = filename.split('/').pop() ?? filename;
  const withoutExt = baseName.replace(/\.[^.]+$/, '').trim();
  return withoutExt.replace(/[\[\]]/g, '') || 'image';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isExternalOrHostedUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    /^(https?:|data:|blob:|mailto:|#)/i.test(trimmed) ||
    trimmed.startsWith('/api/assets/')
  );
}

function safeDecodeUri(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Resolves a relative image reference inside a markdown document to a normalized archive path.
 */
export function resolveRelativeArchivePath(
  docSourcePath: string,
  rawRefPath: string,
): string {
  const cleaned = safeDecodeUri(rawRefPath.trim())
    .replace(/^<|>$/g, '')
    .split(/[?#]/)[0]
    ?.replace(/\\/g, '/')
    .trim() ?? '';

  if (!cleaned) return '';

  // Absolute-from-archive-root path (e.g. /assets/img.png)
  if (cleaned.startsWith('/')) {
    return cleaned.replace(/^\/+/, '').replace(/\/+/g, '/');
  }

  const normalizedDoc = docSourcePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const lastSlash = normalizedDoc.lastIndexOf('/');
  const baseSegments =
    lastSlash >= 0 ? normalizedDoc.slice(0, lastSlash).split('/').filter(Boolean) : [];

  const refSegments = cleaned.split('/').filter(Boolean);
  const stack = [...baseSegments];

  for (const seg of refSegments) {
    if (seg === '.') continue;
    if (seg === '..') {
      stack.pop();
    } else {
      stack.push(seg);
    }
  }

  return stack.join('/');
}

function lookupAssetUrl(
  docSourcePath: string,
  rawRefPath: string,
  assetUrlByPath: ReadonlyMap<string, string>,
  assetUrlByLowerPath: ReadonlyMap<string, string>,
  uniqueAssetUrlByFilename: ReadonlyMap<string, string>,
): string | null {
  if (isExternalOrHostedUrl(rawRefPath)) {
    return null;
  }

  const resolved = resolveRelativeArchivePath(docSourcePath, rawRefPath);
  if (resolved) {
    const exact = assetUrlByPath.get(resolved) ?? assetUrlByLowerPath.get(resolved.toLowerCase());
    if (exact) return exact;
  }

  const direct = safeDecodeUri(rawRefPath.trim())
    .replace(/^<|>$/g, '')
    .split(/[?#]/)[0]
    ?.replace(/\\/g, '/')
    .replace(/^(\.\/|\/)+/, '') ?? '';

  if (direct) {
    const directMatch =
      assetUrlByPath.get(direct) ?? assetUrlByLowerPath.get(direct.toLowerCase());
    if (directMatch) return directMatch;

    const basename = direct.split('/').pop()?.toLowerCase();
    if (basename) {
      const byName = uniqueAssetUrlByFilename.get(basename);
      if (byName) return byName;
    }
  }

  return null;
}

/**
 * Rewrites relative image links in markdown content (standard Markdown, HTML <img>, and Obsidian ![[...]])
 * to their uploaded R2 asset URLs.
 */
export function rewriteMarkdownImageLinks(
  markdown: string,
  docSourcePath: string,
  assetUrlByPath: ReadonlyMap<string, string>,
): string {
  if (assetUrlByPath.size === 0) return markdown;

  const assetUrlByLowerPath = new Map<string, string>();
  const filenameCounts = new Map<string, number>();
  const filenameToUrl = new Map<string, string>();

  for (const [path, url] of assetUrlByPath.entries()) {
    assetUrlByLowerPath.set(path.toLowerCase(), url);
    const basename = path.split('/').pop()?.toLowerCase();
    if (basename) {
      filenameCounts.set(basename, (filenameCounts.get(basename) ?? 0) + 1);
      filenameToUrl.set(basename, url);
    }
  }

  const uniqueAssetUrlByFilename = new Map<string, string>();
  for (const [basename, count] of filenameCounts.entries()) {
    if (count === 1) {
      const url = filenameToUrl.get(basename);
      if (url) uniqueAssetUrlByFilename.set(basename, url);
    }
  }

  // 1. Standard Markdown images: ![alt](<url> "title") or ![alt](url "title")
  let rewritten = markdown.replace(
    /!\[([^\]]*)\]\((\s*(?:<[^>]+>|[^)\s]+))(\s+[^)]*)?\)/g,
    (fullMatch, alt: string, rawTarget: string, titlePart: string | undefined) => {
      const url = lookupAssetUrl(
        docSourcePath,
        rawTarget,
        assetUrlByPath,
        assetUrlByLowerPath,
        uniqueAssetUrlByFilename,
      );
      if (!url) return fullMatch;
      return `![${alt}](${url}${titlePart ?? ''})`;
    },
  );

  // 2. HTML <img ... src="...">
  rewritten = rewritten.replace(
    /(<img\b[^>]*?\bsrc=)(["'])([^"']+)\2/gi,
    (fullMatch, prefix: string, quote: string, rawTarget: string) => {
      const url = lookupAssetUrl(
        docSourcePath,
        rawTarget,
        assetUrlByPath,
        assetUrlByLowerPath,
        uniqueAssetUrlByFilename,
      );
      if (!url) return fullMatch;
      return `${prefix}${quote}${url}${quote}`;
    },
  );

  // 3. Obsidian wiki-style embeds: ![[assets/image.png]] or ![[image.png|300]]
  rewritten = rewritten.replace(
    /!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g,
    (fullMatch, rawTarget: string, altOrSize: string | undefined) => {
      const url = lookupAssetUrl(
        docSourcePath,
        rawTarget,
        assetUrlByPath,
        assetUrlByLowerPath,
        uniqueAssetUrlByFilename,
      );
      if (!url) return fullMatch;
      const alt =
        altOrSize && !/^\d+(?:x\d+)?$/i.test(altOrSize.trim())
          ? altOrSize.trim()
          : extractAltTextFromFilename(rawTarget);
      return `![${alt}](${url})`;
    },
  );

  return rewritten;
}
