import { createFileRoute } from '@tanstack/react-router';
import {
  formatBytes,
  getExtensionForMimeType,
  getImageMimeType,
  isSupportedImageMimeType,
  MAX_IMAGE_ASSET_BYTES,
} from '../../../domain/services/asset-utils';
import { getAssetsBucket } from '../../../infrastructure/auth/better-auth';
import { getOptionalSession } from '../../../infrastructure/auth/session-provider';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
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

        const key = `${crypto.randomUUID()}.${ext}`;
        const arrayBuffer = await fileEntry.arrayBuffer();

        // Re-check actual decoded byte size
        if (arrayBuffer.byteLength > MAX_IMAGE_ASSET_BYTES) {
          return jsonResponse(
            {
              error: `"${filename}" exceeds the 1 MB image size limit.`,
            },
            413,
          );
        }

        await bucket.put(key, arrayBuffer, {
          httpMetadata: {
            contentType,
            cacheControl: 'public, max-age=31536000, immutable',
          },
          customMetadata: {
            userId: session.id,
            originalName: filename.slice(0, 200),
          },
        });

        return jsonResponse({
          key,
          url: `/api/assets/${key}`,
          filename,
          contentType,
          size: arrayBuffer.byteLength,
        });
      },
    },
  },
});
