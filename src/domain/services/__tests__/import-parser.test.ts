import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import {
  buildImportPlanFromEntries,
  parseImportFiles,
  parseZipArchive,
} from '../import-parser.ts';

/**
 * Builds a minimal valid ZIP archive buffer (supports Stored=0 and Deflate=8).
 */
function createTestZip(
  items: ReadonlyArray<{
    readonly name: string;
    readonly content?: string;
    readonly method?: 0 | 8;
  }>,
): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const item of items) {
    const nameBytes = encoder.encode(item.name);
    const rawData = item.content ? encoder.encode(item.content) : new Uint8Array(0);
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

describe('import-parser (ZIP & Markdown)', () => {
  it('extracts nested folders, stored & deflated .md files, and ignores macOS junk', async () => {
    const zipBytes = createTestZip([
      { name: 'docs/' },
      { name: 'docs/getting-started.md', content: '# Start\nHello!', method: 8 },
      { name: 'docs/guides/deep/nested.markdown', content: 'Deep content', method: 0 },
      { name: 'empty-folder/' },
      { name: 'root-note.md', content: '\uFEFF# Root BOM', method: 8 },
      { name: 'docs/diagram.png', content: 'fake-png-bytes', method: 0 },
      { name: '__MACOSX/docs/._getting-started.md', content: 'junk', method: 0 },
      { name: '.DS_Store', content: 'junk', method: 0 },
    ]);

    const entries = await parseZipArchive(zipBytes);
    const plan = buildImportPlanFromEntries(entries);

    assert.deepEqual(plan.folders, [
      'docs',
      'empty-folder',
      'docs/guides',
      'docs/guides/deep',
    ]);
    assert.equal(plan.documents.length, 3);

    const startDoc = plan.documents.find((d) => d.title === 'getting-started');
    assert.equal(startDoc?.folderPath, 'docs');
    assert.equal(startDoc?.rawContent, '# Start\nHello!');

    const deepDoc = plan.documents.find((d) => d.title === 'nested');
    assert.equal(deepDoc?.folderPath, 'docs/guides/deep');
    assert.equal(deepDoc?.rawContent, 'Deep content');

    const rootDoc = plan.documents.find((d) => d.title === 'root-note');
    assert.equal(rootDoc?.folderPath, null);
    assert.equal(rootDoc?.rawContent, '# Root BOM');

    assert.deepEqual(plan.skippedFiles, ['docs/diagram.png']);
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

  it('rejects invalid or corrupted ZIP buffers', async () => {
    await assert.rejects(
      () => parseZipArchive(new Uint8Array([1, 2, 3, 4])),
      /Invalid or corrupted ZIP/,
    );
  });
});
