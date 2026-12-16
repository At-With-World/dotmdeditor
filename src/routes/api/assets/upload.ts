import { createFileRoute } from '@tanstack/react-router';
import {
  bytesToHex,
  formatBytes,
  getExtensionForMimeType,
  getImageMimeType,
  isSupportedImageMimeType,
  MAX_IMAGE_ASSET_BYTES,
  SHA256_HEX_PATTERN,
} from '../../../domain/services/asset-utils';
import { getAssetsBucket } from '../../../infrastructure/auth/better-auth';
import { getOptionalSession } from '../../../infrastructure/auth/session-provider';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function computeSha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const input =
    data instanceof Uint8Array
      ? (() => {
          const copy = new Uint8Array(data.byteLength);
          copy.set(data);
          return copy.buffer;
        })()
      : data;
  const digest = await crypto.subtle.digest('SHA-256', input);
  return bytesToHex(new Uint8Array(digest));
}

export const Route = createFileRoute('/api/assets/upload')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const session = await getOptionalSession();
        if (!session) {
          return jsonResponse(
            { error: 'Unauthorized: please sign in to upload images.' },
            401,
          );
        }

        let formData: FormData;
        try {
          formData = await request.formData();
        } catch {
          return jsonResponse({ error: 'Invalid multipart form data.' }, 400);
        }

        const fileEntry = formData.get('file');
        if (!(fileEntry instanceof File)) {
          return jsonResponse({ error: 'Missing image file.' }, 400);
        }

        const filename = fileEntry.name || 'image.png';
        if (fileEntry.size === 0) {
          return jsonResponse({ error: `"${filename}" is empty.` }, 400);
        }

        if (fileEntry.size > MAX_IMAGE_ASSET_BYTES) {
          return jsonResponse(
            {
              error: `"${filename}" (${formatBytes(fileEntry.size)}) exceeds the 1 MB image size limit.`,
            },
            413,
          );
        }

        const contentType =
          (fileEntry.type && isSupportedImageMimeType(fileEntry.type)
            ? fileEntry.type.split(';')[0]?.trim().toLowerCase()
            : getImageMimeType(filename)) ?? '';

        if (!contentType || !isSupportedImageMimeType(contentType)) {
          return jsonResponse(
            {
              error: `Unsupported image format for "${filename}". Supported: PNG, JPG, GIF, WebP, SVG, AVIF.`,
            },
            415,
          );
        }

        const ext = getExtensionForMimeType(contentType, filename);
        if (!ext) {
          return jsonResponse({ error: 'Could not determine image extension.' }, 415);
        }

        let bucket: R2Bucket;
        try {
          bucket = getAssetsBucket();
        } catch (err: unknown) {
          return jsonResponse(
            {
              error:
                err instanceof Error
                  ? err.message
                  : 'Image storage is not configured.',
            },
            503,
          );
        }

        const arrayBuffer = await fileEntry.arrayBuffer();

        // Re-check actual decoded byte size
        if (arrayBuffer.byteLength === 0) {
          return jsonResponse({ error: `"${filename}" is empty.` }, 400);
        }
        if (arrayBuffer.byteLength > MAX_IMAGE_ASSET_BYTES) {
          return jsonResponse(
            {
              error: `"${filename}" exceeds the 1 MB image size limit.`,
            },
            413,
          );
        }

        // End-to-end SHA-256 integrity check
        const actualSha256 = await computeSha256Hex(arrayBuffer);
        const clientSha256Entry = formData.get('sha256');
        if (typeof clientSha256Entry === 'string' && clientSha256Entry.trim().length > 0) {
          const expectedSha256 = clientSha256Entry.trim().toLowerCase();
          if (!SHA256_HEX_PATTERN.test(expectedSha256)) {
            return jsonResponse({ error: 'Invalid SHA-256 checksum format.' }, 400);
          }
          if (expectedSha256 !== actualSha256) {
            return jsonResponse(
              {
                error: `Upload corrupted for "${filename}": checksum mismatch. Please retry.`,
              },
              400,
            );
          }
        }

        // Per-user content-addressed deterministic key (prevents duplicates & keeps user isolation)
        const scopedInput = new TextEncoder().encode(`u:${session.id}:${actualSha256}`);
        const scopedHash = (await computeSha256Hex(scopedInput)).slice(0, 40);
        const key = `${scopedHash}.${ext}`;

        // Deduplicate: if identical asset already exists in R2 for this user, reuse it
        const existing = await bucket.head(key);
        if (existing) {
          return jsonResponse({
            key,
            url: `/api/assets/${key}`,
            filename,
            contentType,
            size: arrayBuffer.byteLength,
            deduplicated: true,
          });
        }

        await bucket.put(key, arrayBuffer, {
          sha256: actualSha256,
          httpMetadata: {
            contentType,
            cacheControl: 'public, max-age=31536000, immutable',
          },
          customMetadata: {
            userId: session.id,
            originalName: filename.slice(0, 200),
            sha256: actualSha256,
          },
        });

        return jsonResponse({
          key,
          url: `/api/assets/${key}`,
          filename,
          contentType,
          size: arrayBuffer.byteLength,
          deduplicated: false,
        });
      },
    },
  },
});
