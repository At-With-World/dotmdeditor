import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import {
  ASSET_KEY_PATTERN,
  MAX_IMAGE_ASSET_BYTES,
  rewriteMarkdownImageLinks,
} from '../asset-utils.ts';
import {
  buildImportPlanFromEntries,
  MAX_ZIP_FILE_BYTES,
  parseImportFiles,
  parseZipArchive,
} from '../import-parser.ts';

/**
 * Builds a minimal valid ZIP archive buffer (supports Stored=0 and Deflate=8).
 */
function createTestZip(
  items: ReadonlyArray<{
    readonly name: string;
    readonly content?: string | Uint8Array;
    readonly method?: 0 | 8;
  }>,
): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const item of items) {
    const nameBytes = encoder.encode(item.name);
    const rawData =
      item.content instanceof Uint8Array
        ? item.content
        : item.content
          ? encoder.encode(item.content)
          : new Uint8Array(0);
    const method = item.method ?? 8;
    const compressedData =
      method === 8 && rawData.byteLength > 0
        ? new Uint8Array(deflateRawSync(rawData))
        : rawData;
    const actualMethod = method === 8 && rawData.byteLength > 0 ? 8 : 0;

    // Local file header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.byteLength);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, actualMethod, true);
    lv.setUint32(18, compressedData.byteLength, true);
    lv.setUint32(22, rawData.byteLength, true);
    lv.setUint16(26, nameBytes.byteLength, true);
    localHeader.set(nameBytes, 30);

    // Central directory header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.byteLength);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, actualMethod, true);
    cv.setUint32(20, compressedData.byteLength, true);
    cv.setUint32(24, rawData.byteLength, true);
    cv.setUint16(28, nameBytes.byteLength, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, compressedData);
    centralParts.push(centralHeader);
    offset += localHeader.byteLength + compressedData.byteLength;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.byteLength, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, items.length, true);
  ev.setUint16(10, items.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalSize = offset + centralSize + eocd.byteLength;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, cursor);
    cursor += part.byteLength;
  }
  return output;
}

describe('import-parser (ZIP, Markdown & Image Assets)', () => {
  it('extracts nested folders, .md files, and image assets while pruning asset-only folders and macOS junk', async () => {
    const zipBytes = createTestZip([
      { name: 'docs/' },
      { name: 'docs/getting-started.md', content: '# Start\n![d](../assets/diagram.png)', method: 8 },
      { name: 'docs/guides/deep/nested.markdown', content: 'Deep content', method: 0 },
      { name: 'empty-folder/' },
      { name: 'root-note.md', content: '\uFEFF# Root BOM', method: 8 },
      { name: 'assets/' },
      { name: 'assets/diagram.png', content: new Uint8Array([137, 80, 78, 71]), method: 0 },
      { name: 'docs/archive.pdf', content: 'pdf-bytes', method: 0 },
      { name: '__MACOSX/docs/._getting-started.md', content: 'junk', method: 0 },
      { name: '.DS_Store', content: 'junk', method: 0 },
    ]);

    const entries = await parseZipArchive(zipBytes);
    const plan = buildImportPlanFromEntries(entries);

    // Notice "assets" is pruned because it only contains image assets, while "empty-folder" is kept
    assert.deepEqual(plan.folders, [
      'docs',
      'empty-folder',
      'docs/guides',
      'docs/guides/deep',
    ]);
    assert.equal(plan.documents.length, 3);
    assert.equal(plan.assets.length, 1);
    assert.equal(plan.assets[0]?.sourcePath, 'assets/diagram.png');
    assert.equal(plan.assets[0]?.mimeType, 'image/png');
    assert.equal(plan.assets[0]?.size, 4);
    const assetBytes = await plan.assets[0]?.readBytes();
    assert.deepEqual(assetBytes, new Uint8Array([137, 80, 78, 71]));
    assert.deepEqual(plan.skippedFiles, ['docs/archive.pdf']);
    assert.equal(plan.oversizedAssets.length, 0);
  });

  it('flags images larger than 1 MB as oversizedAssets and skips them', async () => {
    const hugePng = new Uint8Array(MAX_IMAGE_ASSET_BYTES + 100);
    const smallPng = new Uint8Array([137, 80, 78, 71]);

    const zipBytes = createTestZip([
      { name: 'note.md', content: '# Test', method: 8 },
      { name: 'assets/huge.png', content: hugePng, method: 8 },
      { name: 'assets/small.png', content: smallPng, method: 0 },
    ]);

    const entries = await parseZipArchive(zipBytes);
    const plan = buildImportPlanFromEntries(entries);

    assert.equal(plan.assets.length, 1);
    assert.equal(plan.assets[0]?.sourcePath, 'assets/small.png');
    assert.equal(plan.oversizedAssets.length, 1);
    assert.equal(plan.oversizedAssets[0]?.sourcePath, 'assets/huge.png');
  });

  it('rewrites Markdown, HTML img, and Obsidian image embeds to uploaded asset URLs', () => {
    const assetMap = new Map<string, string>([
      ['assets/diagram.png', '/api/assets/uuid-1.png'],
      ['docs/assets/shot 1.jpg', '/api/assets/uuid-2.jpg'],
    ]);

    const input = [
      '![Diagram](../assets/diagram.png)',
      '![Shot](./assets/shot%201.jpg "caption")',
      '<img src="../assets/diagram.png" width="400" />',
      '![[diagram.png|300]]',
      '![External](https://example.com/pic.png)',
    ].join('\n');

    const rewritten = rewriteMarkdownImageLinks(input, 'docs/intro.md', assetMap);

    assert.equal(
      rewritten,
      [
        '![Diagram](/api/assets/uuid-1.png)',
        '![Shot](/api/assets/uuid-2.jpg "caption")',
        '<img src="/api/assets/uuid-1.png" width="400" />',
        '![diagram](/api/assets/uuid-1.png)',
        '![External](https://example.com/pic.png)',
      ].join('\n'),
    );
  });

  it('parses direct .md files and .zip files together via parseImportFiles', async () => {
    const zipBytes = createTestZip([
      { name: 'project/readme.md', content: '# Project', method: 8 },
    ]);

    const plan = await parseImportFiles([
      {
        name: 'standalone.md',
        text: async () => '# Standalone',
        arrayBuffer: async () => new ArrayBuffer(0),
      },
      {
        name: 'bundle.zip',
        text: async () => '',
        arrayBuffer: async () => zipBytes.buffer.slice(0) as ArrayBuffer,
      },
    ]);

    assert.deepEqual(plan.folders, ['project']);
    assert.equal(plan.documents.length, 2);
    assert.equal(plan.documents[0]?.title, 'standalone');
    assert.equal(plan.documents[0]?.folderPath, null);
    assert.equal(plan.documents[1]?.title, 'readme');
    assert.equal(plan.documents[1]?.folderPath, 'project');
  });

  it('rejects ZIP files larger than 100 MB before reading', async () => {
    await assert.rejects(
      () =>
        parseImportFiles([
          {
            name: 'huge.zip',
            size: MAX_ZIP_FILE_BYTES + 1,
            text: async () => '',
            arrayBuffer: async () => {
              throw new Error('Should not read arrayBuffer for oversized zip');
            },
          },
        ]),
      /100 MB ZIP size limit/,
    );
  });

  it('validates both legacy UUID and SHA-256 content-addressed asset keys', () => {
    assert.equal(
      ASSET_KEY_PATTERN.test('550e8400-e29b-41d4-a716-446655440000.png'),
      true,
    );
    assert.equal(
      ASSET_KEY_PATTERN.test('0123456789abcdef0123456789abcdef01234567.webp'),
      true,
    );
    assert.equal(ASSET_KEY_PATTERN.test('../secret.png'), false);
    assert.equal(ASSET_KEY_PATTERN.test('short.png'), false);
  });

  it('rejects invalid or corrupted ZIP buffers', async () => {
    await assert.rejects(
      () => parseZipArchive(new Uint8Array([1, 2, 3, 4])),
      /Invalid or corrupted ZIP/,
    );
  });
});
