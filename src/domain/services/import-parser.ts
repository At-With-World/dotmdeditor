import { DEFAULT_DOCUMENT_TITLE } from '../entities/document.ts';
import { DEFAULT_FOLDER_NAME } from '../entities/folder.ts';

export const MAX_IMPORT_FOLDERS = 200;
export const MAX_IMPORT_DOCUMENTS = 200;
export const MAX_IMPORT_FOLDER_DEPTH = 20;
export const MAX_ZIP_ENTRIES = 10_000;
export const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;

export interface ImportDocumentItem {
  readonly folderPath: string | null;
  readonly title: string;
  readonly rawContent: string;
  readonly sourcePath: string;
}

export interface ImportPlan {
  readonly folders: readonly string[];
  readonly documents: readonly ImportDocumentItem[];
  readonly skippedFiles: readonly string[];
}

export interface RawArchiveEntry {
  readonly path: string;
  readonly isDirectory: boolean;
  readonly content?: string;
}

export interface ImportFileLike {
  readonly name: string;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

const MARKDOWN_EXT_REGEX = /\.(md|markdown)$/i;
const ZIP_EXT_REGEX = /\.zip$/i;

export function isMarkdownFilename(filename: string): boolean {
  return MARKDOWN_EXT_REGEX.test(filename.trim());
}

export function isZipFilename(filename: string): boolean {
  return ZIP_EXT_REGEX.test(filename.trim());
}

export function extractTitleFromFilename(filename: string): string {
  const baseName = filename.split('/').pop() ?? filename;
  const withoutExt = baseName.replace(MARKDOWN_EXT_REGEX, '').trim();
  if (!withoutExt) {
    return DEFAULT_DOCUMENT_TITLE;
  }
  return withoutExt.slice(0, 200);
}

export function normalizeArchivePath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/')
    .replace(/\/+$/, '');
}

export function isIgnoredArchivePath(normalizedPath: string): boolean {
  if (!normalizedPath) return true;
  const segments = normalizedPath.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return true;
    if (seg === '__MACOSX') return true;
    if (seg === '.DS_Store' || seg === 'Thumbs.db') return true;
    if (seg.startsWith('._')) return true;
    if (seg.startsWith('.')) return true;
  }
  return false;
}

function stripUtf8Bom(text: string): string {
  return text.startsWith('\uFEFF') ? text.slice(1) : text;
}

function addFolderAndAncestors(folderSet: Set<string>, folderPath: string): void {
  const segments = folderPath.split('/').filter(Boolean);
  let current = '';
  for (const segment of segments) {
    const cleanSegment = segment.trim().slice(0, 120) || DEFAULT_FOLDER_NAME;
    current = current ? `${current}/${cleanSegment}` : cleanSegment;
    folderSet.add(current);
  }
}

function sanitizeFolderPath(folderPath: string): string {
  return folderPath
    .split('/')
    .filter(Boolean)
    .map((seg) => seg.trim().slice(0, 120) || DEFAULT_FOLDER_NAME)
    .join('/');
}

export function buildImportPlanFromEntries(
  entries: readonly RawArchiveEntry[],
): ImportPlan {
  const folderSet = new Set<string>();
  const documents: ImportDocumentItem[] = [];
  const skippedFiles: string[] = [];

  for (const entry of entries) {
    const normalized = normalizeArchivePath(entry.path);
    if (isIgnoredArchivePath(normalized)) {
      continue;
    }

    if (entry.isDirectory) {
      addFolderAndAncestors(folderSet, normalized);
      continue;
    }

    const lastSlash = normalized.lastIndexOf('/');
    const rawFolderPath = lastSlash >= 0 ? normalized.slice(0, lastSlash) : null;
    const filename = lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;

    if (!isMarkdownFilename(filename)) {
      skippedFiles.push(normalized);
      continue;
    }

    let folderPath: string | null = null;
    if (rawFolderPath) {
      addFolderAndAncestors(folderSet, rawFolderPath);
      folderPath = sanitizeFolderPath(rawFolderPath);
    }

    documents.push({
      folderPath,
      title: extractTitleFromFilename(filename),
      rawContent: stripUtf8Bom(entry.content ?? ''),
      sourcePath: normalized,
    });
  }

  const sortedFolders = [...folderSet].sort((a, b) => {
    const depthA = a.split('/').length;
    const depthB = b.split('/').length;
    if (depthA !== depthB) return depthA - depthB;
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  });

  if (sortedFolders.length > MAX_IMPORT_FOLDERS) {
    throw new Error(
      `Import exceeds the maximum of ${MAX_IMPORT_FOLDERS} folders (found ${sortedFolders.length}).`,
    );
  }
  if (documents.length > MAX_IMPORT_DOCUMENTS) {
    throw new Error(
      `Import exceeds the maximum of ${MAX_IMPORT_DOCUMENTS} notes (found ${documents.length}).`,
    );
  }

  return {
    folders: sortedFolders,
    documents,
    skippedFiles,
  };
}

async function inflateRaw(
  compressed: Uint8Array,
  maxBytes: number = MAX_SINGLE_FILE_BYTES,
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support ZIP decompression.');
  }

  const effectiveLimit = Math.min(maxBytes, MAX_SINGLE_FILE_BYTES);
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);

  const writePromise = writer.write(copy).then(() => writer.close());
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    totalLength += value.byteLength;
    if (totalLength > effectiveLimit) {
      await reader.cancel();
      if (effectiveLimit < MAX_SINGLE_FILE_BYTES) {
        throw new Error('Total uncompressed markdown content exceeds the 25 MB limit.');
      }
      throw new Error('A file inside the ZIP archive exceeds the 5 MB limit.');
    }
  }

  await writePromise;

  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;

function findEocdOffset(bytes: Uint8Array, view: DataView): number {
  const minOffset = Math.max(0, bytes.length - 22 - 65535);
  for (let offset = bytes.length - 22; offset >= minOffset; offset--) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) {
      const commentLength = view.getUint16(offset + 20, true);
      if (offset + 22 + commentLength === bytes.length) {
        return offset;
      }
    }
  }
  return -1;
}

export async function parseZipArchive(
  input: ArrayBuffer | Uint8Array,
): Promise<RawArchiveEntry[]> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 22) {
    throw new Error('Invalid or corrupted ZIP file.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocdOffset = findEocdOffset(bytes, view);
  if (eocdOffset < 0) {
    throw new Error('Invalid or corrupted ZIP file (missing central directory).');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error(`ZIP archive exceeds the maximum of ${MAX_ZIP_ENTRIES} entries.`);
  }
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);
  if (centralDirOffset >= bytes.byteLength) {
    throw new Error('Invalid or corrupted ZIP file.');
  }

  const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
  const entries: RawArchiveEntry[] = [];
  let pos = centralDirOffset;
  let totalUncompressedBytes = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > bytes.byteLength) {
      throw new Error('Invalid or corrupted ZIP file (truncated central directory).');
    }
    if (view.getUint32(pos, true) !== CENTRAL_DIR_SIGNATURE) {
      throw new Error('Invalid or corrupted ZIP file (bad central directory header).');
    }

    const compressionMethod = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLength = view.getUint16(pos + 28, true);
    const extraLength = view.getUint16(pos + 30, true);
    const commentLength = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);

    if (pos + 46 + nameLength > bytes.byteLength) {
      throw new Error('Invalid or corrupted ZIP file.');
    }

    const rawName = utf8Decoder.decode(
      bytes.subarray(pos + 46, pos + 46 + nameLength),
    );
    pos += 46 + nameLength + extraLength + commentLength;

    const isDirectory = rawName.endsWith('/');
    const normalized = normalizeArchivePath(rawName);
    if (isIgnoredArchivePath(normalized)) {
      continue;
    }

    if (isDirectory) {
      entries.push({ path: normalized, isDirectory: true });
      continue;
    }

    const filename = normalized.split('/').pop() ?? normalized;
    if (!isMarkdownFilename(filename)) {
      // Skip decompressing non-markdown files, but record them so UI can report skipped count
      entries.push({ path: normalized, isDirectory: false });
      continue;
    }

    if (uncompressedSize > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`"${filename}" exceeds the 5 MB file size limit.`);
    }
    if (compressionMethod === 0 && compressedSize > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`"${filename}" exceeds the 5 MB file size limit.`);
    }

    const remainingBytes = MAX_TOTAL_UNCOMPRESSED_BYTES - totalUncompressedBytes;
    if (remainingBytes < 0 || uncompressedSize > remainingBytes) {
      throw new Error('Total uncompressed markdown content exceeds the 25 MB limit.');
    }

    if (localHeaderOffset + 30 > bytes.byteLength) {
      throw new Error('Invalid or corrupted ZIP file (bad local header offset).');
    }
    if (view.getUint32(localHeaderOffset, true) !== LOCAL_FILE_SIGNATURE) {
      throw new Error('Invalid or corrupted ZIP file (bad local file header).');
    }

    const localNameLength = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLength = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > bytes.byteLength) {
      throw new Error('Invalid or corrupted ZIP file (truncated file data).');
    }

    const compressedSlice = bytes.subarray(dataStart, dataEnd);
    let uncompressedBytes: Uint8Array;

    if (compressionMethod === 0) {
      if (compressedSlice.byteLength > remainingBytes) {
        throw new Error('Total uncompressed markdown content exceeds the 25 MB limit.');
      }
      uncompressedBytes = compressedSlice;
    } else if (compressionMethod === 8) {
      uncompressedBytes = await inflateRaw(compressedSlice, remainingBytes);
    } else {
      throw new Error(
        `Unsupported ZIP compression method (${compressionMethod}) for "${filename}".`,
      );
    }

    totalUncompressedBytes += uncompressedBytes.byteLength;
    if (totalUncompressedBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('Total uncompressed markdown content exceeds the 25 MB limit.');
    }

    const content = stripUtf8Bom(utf8Decoder.decode(uncompressedBytes));
    entries.push({
      path: normalized,
      isDirectory: false,
      content,
    });
  }

  return entries;
}

export async function parseImportFiles(
  files: readonly ImportFileLike[],
): Promise<ImportPlan> {
  const allEntries: RawArchiveEntry[] = [];

  for (const file of files) {
    if (isZipFilename(file.name)) {
      const buffer = await file.arrayBuffer();
      const zipEntries = await parseZipArchive(buffer);
      allEntries.push(...zipEntries);
    } else if (isMarkdownFilename(file.name)) {
      const text = await file.text();
      if (text.length > MAX_SINGLE_FILE_BYTES) {
        throw new Error(`"${file.name}" exceeds the 5 MB file size limit.`);
      }
      allEntries.push({
        path: file.name,
        isDirectory: false,
        content: text,
      });
    } else {
      allEntries.push({
        path: file.name,
        isDirectory: false,
      });
    }
  }

  return buildImportPlanFromEntries(allEntries);
}
