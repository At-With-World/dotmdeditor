import { DEFAULT_DOCUMENT_TITLE } from '../entities/document.ts';
import { DEFAULT_FOLDER_NAME } from '../entities/folder.ts';
import {
  formatBytes,
  getImageMimeType,
  isImageFilename,
  MAX_IMAGE_ASSET_BYTES,
  MAX_IMPORT_ASSETS,
} from './asset-utils.ts';

export const MAX_ZIP_FILE_BYTES = 100 * 1024 * 1024; // 100 MB
export const MAX_IMPORT_FOLDERS = 200;
export const MAX_IMPORT_FOLDER_DEPTH = 20;
export const MAX_IMPORT_DOCUMENTS = 200; // per server request batch
export const MAX_TOTAL_IMPORT_DOCUMENTS = 1000; // total per import session
export const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_TOTAL_UNCOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB

export interface ImportDocumentItem {
  readonly folderPath: string | null;
  readonly title: string;
  readonly rawContent: string;
  readonly sourcePath: string;
}

export interface ImportAssetItem {
  readonly sourcePath: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly size: number;
  readBytes(): Promise<Uint8Array>;
}

export interface OversizedAssetItem {
  readonly sourcePath: string;
  readonly size: number;
}

export interface ImportPlan {
  readonly folders: readonly string[];
  readonly documents: readonly ImportDocumentItem[];
  readonly assets: readonly ImportAssetItem[];
  readonly oversizedAssets: readonly OversizedAssetItem[];
  readonly skippedFiles: readonly string[];
}

export interface RawArchiveEntry {
  readonly path: string;
  readonly isDirectory: boolean;
  readonly content?: string;
  readonly binaryContent?: Uint8Array;
  readonly readBinary?: () => Promise<Uint8Array>;
  readonly binarySize?: number;
  readonly mimeType?: string;
  readonly oversizedBytes?: number;
}

export interface ImportFileLike {
  readonly name: string;
  readonly size?: number;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
  slice?(start?: number, end?: number): Blob;
}

export interface ZipByteSource {
  readonly size: number;
  readSlice(start: number, end: number): Promise<Uint8Array>;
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
  const explicitDirs = new Set<string>();
  const docFolders = new Set<string>();
  const assetFolders = new Set<string>();
  const documents: ImportDocumentItem[] = [];
  const assets: ImportAssetItem[] = [];
  const oversizedAssets: OversizedAssetItem[] = [];
  const skippedFiles: string[] = [];

  for (const entry of entries) {
    const normalized = normalizeArchivePath(entry.path);
    if (isIgnoredArchivePath(normalized)) {
      continue;
    }

    if (entry.isDirectory) {
      addFolderAndAncestors(explicitDirs, normalized);
      continue;
    }

    const lastSlash = normalized.lastIndexOf('/');
    const rawFolderPath = lastSlash >= 0 ? normalized.slice(0, lastSlash) : null;
    const filename = lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;

    if (isMarkdownFilename(filename)) {
      let folderPath: string | null = null;
      if (rawFolderPath) {
        addFolderAndAncestors(docFolders, rawFolderPath);
        folderPath = sanitizeFolderPath(rawFolderPath);
      }

      documents.push({
        folderPath,
        title: extractTitleFromFilename(filename),
        rawContent: stripUtf8Bom(entry.content ?? ''),
        sourcePath: normalized,
      });
      continue;
    }

    if (isImageFilename(filename)) {
      if (rawFolderPath) {
        addFolderAndAncestors(assetFolders, rawFolderPath);
      }

      if (entry.oversizedBytes !== undefined) {
        oversizedAssets.push({
          sourcePath: normalized,
          size: entry.oversizedBytes,
        });
        continue;
      }

      const declaredSize = entry.binarySize ?? entry.binaryContent?.byteLength ?? 0;
      if (declaredSize > MAX_IMAGE_ASSET_BYTES) {
        oversizedAssets.push({
          sourcePath: normalized,
          size: declaredSize,
        });
        continue;
      }

      if (entry.readBinary && declaredSize > 0) {
        const mimeType = entry.mimeType ?? getImageMimeType(filename) ?? 'image/png';
        assets.push({
          sourcePath: normalized,
          filename,
          mimeType,
          size: declaredSize,
          readBytes: entry.readBinary,
        });
        continue;
      }

      if (entry.binaryContent && entry.binaryContent.byteLength > 0) {
        const bytes = entry.binaryContent;
        const mimeType = entry.mimeType ?? getImageMimeType(filename) ?? 'image/png';
        assets.push({
          sourcePath: normalized,
          filename,
          mimeType,
          size: bytes.byteLength,
          readBytes: async () => bytes,
        });
        continue;
      }
    }

    skippedFiles.push(normalized);
  }

  // Keep all folders that contain markdown documents, plus explicit empty folders
  // that are NOT purely media/asset directories.
  const finalFolderSet = new Set<string>(docFolders);
  for (const dir of explicitDirs) {
    if (docFolders.has(dir) || !assetFolders.has(dir)) {
      finalFolderSet.add(dir);
    }
  }

  const sortedFolders = [...finalFolderSet].sort((a, b) => {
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
  if (documents.length > MAX_TOTAL_IMPORT_DOCUMENTS) {
    throw new Error(
      `Import exceeds the maximum of ${MAX_TOTAL_IMPORT_DOCUMENTS} notes (found ${documents.length}).`,
    );
  }
  if (assets.length > MAX_IMPORT_ASSETS) {
    throw new Error(
      `Import exceeds the maximum of ${MAX_IMPORT_ASSETS} image assets (found ${assets.length}).`,
    );
  }

  return {
    folders: sortedFolders,
    documents,
    assets,
    oversizedAssets,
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
    if (totalLength > maxBytes) {
      await reader.cancel();
      throw new Error('SIZE_LIMIT_EXCEEDED');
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

function createBufferZipSource(input: ArrayBuffer | Uint8Array): ZipByteSource {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return {
    size: bytes.byteLength,
    async readSlice(start: number, end: number): Promise<Uint8Array> {
      return bytes.subarray(start, end);
    },
  };
}

function createFileZipSource(file: ImportFileLike): ZipByteSource {
  if (typeof file.slice === 'function' && typeof file.size === 'number') {
    const sliceFn = file.slice.bind(file);
    return {
      size: file.size,
      async readSlice(start: number, end: number): Promise<Uint8Array> {
        const buf = await sliceFn(start, end).arrayBuffer();
        return new Uint8Array(buf);
      },
    };
  }

  let cachedBytes: Uint8Array | null = null;
  return {
    size: file.size ?? 0,
    async readSlice(start: number, end: number): Promise<Uint8Array> {
      if (!cachedBytes) {
        cachedBytes = new Uint8Array(await file.arrayBuffer());
      }
      return cachedBytes.subarray(start, end);
    },
  };
}

async function extractEntryBytes(
  source: ZipByteSource,
  localHeaderOffset: number,
  compressedSize: number,
  compressionMethod: number,
  filename: string,
  maxBytes: number,
): Promise<Uint8Array> {
  if (localHeaderOffset + 30 > source.size) {
    throw new Error('Invalid or corrupted ZIP file (bad local header offset).');
  }

  const localHeaderBytes = await source.readSlice(
    localHeaderOffset,
    localHeaderOffset + 30,
  );
  const localView = new DataView(
    localHeaderBytes.buffer,
    localHeaderBytes.byteOffset,
    localHeaderBytes.byteLength,
  );

  if (localView.getUint32(0, true) !== LOCAL_FILE_SIGNATURE) {
    throw new Error('Invalid or corrupted ZIP file (bad local file header).');
  }

  const localNameLength = localView.getUint16(26, true);
  const localExtraLength = localView.getUint16(28, true);
  const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
  const dataEnd = dataStart + compressedSize;

  if (dataEnd > source.size) {
    throw new Error('Invalid or corrupted ZIP file (truncated file data).');
  }

  const compressedSlice = await source.readSlice(dataStart, dataEnd);

  if (compressionMethod === 0) {
    if (compressedSlice.byteLength > maxBytes) {
      throw new Error('SIZE_LIMIT_EXCEEDED');
    }
    const copy = new Uint8Array(compressedSlice.byteLength);
    copy.set(compressedSlice);
    return copy;
  }

  if (compressionMethod === 8) {
    return await inflateRaw(compressedSlice, maxBytes);
  }

  throw new Error(
    `Unsupported ZIP compression method (${compressionMethod}) for "${filename}".`,
  );
}

export async function parseZipSource(
  source: ZipByteSource,
): Promise<RawArchiveEntry[]> {
  if (source.size > MAX_ZIP_FILE_BYTES) {
    throw new Error(
      `ZIP file (${formatBytes(source.size)}) exceeds the ${formatBytes(MAX_ZIP_FILE_BYTES)} limit.`,
    );
  }
  if (source.size < 22) {
    throw new Error('Invalid or corrupted ZIP file.');
  }

  // Read only the tail (max 65557 bytes) to locate EOCD without loading the whole ZIP
  const tailStart = Math.max(0, source.size - 22 - 65535);
  const tailBytes = await source.readSlice(tailStart, source.size);
  const tailView = new DataView(
    tailBytes.buffer,
    tailBytes.byteOffset,
    tailBytes.byteLength,
  );

  const eocdOffsetInTail = findEocdOffset(tailBytes, tailView);
  if (eocdOffsetInTail < 0) {
    throw new Error('Invalid or corrupted ZIP file (missing central directory).');
  }

  const totalEntries = tailView.getUint16(eocdOffsetInTail + 10, true);
  const centralDirSize = tailView.getUint32(eocdOffsetInTail + 12, true);
  const centralDirOffset = tailView.getUint32(eocdOffsetInTail + 16, true);

  if (
    centralDirOffset >= source.size ||
    centralDirOffset + centralDirSize > source.size
  ) {
    throw new Error('Invalid or corrupted ZIP file.');
  }

  // Read only the Central Directory bytes
  const cdBytes = await source.readSlice(
    centralDirOffset,
    centralDirOffset + centralDirSize,
  );
  const cdView = new DataView(
    cdBytes.buffer,
    cdBytes.byteOffset,
    cdBytes.byteLength,
  );

  const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
  const entries: RawArchiveEntry[] = [];
  let pos = 0;
  let totalUncompressedBytes = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (pos + 46 > cdBytes.byteLength) {
      throw new Error('Invalid or corrupted ZIP file (truncated central directory).');
    }
    if (cdView.getUint32(pos, true) !== CENTRAL_DIR_SIGNATURE) {
      throw new Error('Invalid or corrupted ZIP file (bad central directory header).');
    }

    const compressionMethod = cdView.getUint16(pos + 10, true);
    const compressedSize = cdView.getUint32(pos + 20, true);
    const uncompressedSize = cdView.getUint32(pos + 24, true);
    const nameLength = cdView.getUint16(pos + 28, true);
    const extraLength = cdView.getUint16(pos + 30, true);
    const commentLength = cdView.getUint16(pos + 32, true);
    const localHeaderOffset = cdView.getUint32(pos + 42, true);

    if (pos + 46 + nameLength > cdBytes.byteLength) {
      throw new Error('Invalid or corrupted ZIP file.');
    }

    const rawName = utf8Decoder.decode(
      cdBytes.subarray(pos + 46, pos + 46 + nameLength),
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
    const isMd = isMarkdownFilename(filename);
    const imageMime = !isMd ? getImageMimeType(filename) : null;

    if (!isMd && !imageMime) {
      entries.push({ path: normalized, isDirectory: false });
      continue;
    }

    if (imageMime && uncompressedSize > MAX_IMAGE_ASSET_BYTES) {
      entries.push({
        path: normalized,
        isDirectory: false,
        mimeType: imageMime,
        oversizedBytes: uncompressedSize,
      });
      continue;
    }

    if (isMd && uncompressedSize > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`"${filename}" exceeds the 5 MB file size limit.`);
    }

    totalUncompressedBytes += uncompressedSize;
    if (totalUncompressedBytes > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('Total uncompressed archive content exceeds the 100 MB limit.');
    }

    if (isMd) {
      let uncompressedBytes: Uint8Array;
      try {
        uncompressedBytes = await extractEntryBytes(
          source,
          localHeaderOffset,
          compressedSize,
          compressionMethod,
          filename,
          MAX_SINGLE_FILE_BYTES,
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.message === 'SIZE_LIMIT_EXCEEDED') {
          throw new Error(`"${filename}" exceeds the 5 MB file size limit.`);
        }
        throw err;
      }

      entries.push({
        path: normalized,
        isDirectory: false,
        content: stripUtf8Bom(utf8Decoder.decode(uncompressedBytes)),
      });
    } else if (imageMime) {
      // Lazy reader: only slice & decompress image bytes when uploading to R2
      entries.push({
        path: normalized,
        isDirectory: false,
        mimeType: imageMime,
        binarySize: uncompressedSize,
        readBinary: async () => {
          try {
            return await extractEntryBytes(
              source,
              localHeaderOffset,
              compressedSize,
              compressionMethod,
              filename,
              MAX_IMAGE_ASSET_BYTES,
            );
          } catch (err: unknown) {
            if (err instanceof Error && err.message === 'SIZE_LIMIT_EXCEEDED') {
              throw new Error(`"${filename}" exceeds the 1 MB image size limit.`);
            }
            throw err;
          }
        },
      });
    }
  }

  return entries;
}

export async function parseZipArchive(
  input: ArrayBuffer | Uint8Array,
): Promise<RawArchiveEntry[]> {
  return await parseZipSource(createBufferZipSource(input));
}

export async function parseImportFiles(
  files: readonly ImportFileLike[],
): Promise<ImportPlan> {
  const allEntries: RawArchiveEntry[] = [];

  for (const file of files) {
    if (isZipFilename(file.name)) {
      if (typeof file.size === 'number' && file.size > MAX_ZIP_FILE_BYTES) {
        throw new Error(
          `"${file.name}" (${formatBytes(file.size)}) exceeds the 100 MB ZIP size limit.`,
        );
      }

      if (typeof file.slice === 'function' && typeof file.size === 'number') {
        const zipEntries = await parseZipSource(createFileZipSource(file));
        allEntries.push(...zipEntries);
      } else {
        const buffer = await file.arrayBuffer();
        const zipEntries = await parseZipArchive(buffer);
        allEntries.push(...zipEntries);
      }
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
