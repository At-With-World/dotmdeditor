import { createFileRoute } from '@tanstack/react-router';
import {
  ASSET_KEY_PATTERN,
  getImageMimeType,
} from '../../../domain/services/asset-utils';
import { getAssetsBucket } from '../../../infrastructure/auth/better-auth';

export const Route = createFileRoute('/api/assets/$key')({
  server: {
    handlers: {
      GET: async ({ params }: { params: { key: string } }) => {
        const key = params.key;
        if (!key || !ASSET_KEY_PATTERN.test(key)) {
          return new Response('Invalid asset key', { status: 400 });
        }

        let bucket: R2Bucket;
        try {
          bucket = getAssetsBucket();
        } catch {
          return new Response('Asset storage not configured', { status: 503 });
        }

        const object = await bucket.get(key);
        if (!object) {
          return new Response('Asset not found', { status: 404 });
        }

        const contentType =
          object.httpMetadata?.contentType ??
          getImageMimeType(key) ??
          'application/octet-stream';

        const headers = new Headers();
        headers.set('Content-Type', contentType);
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        headers.set('X-Content-Type-Options', 'nosniff');
        if (object.httpEtag) {
          headers.set('ETag', object.httpEtag);
        }
        if (contentType === 'image/svg+xml') {
          headers.set('Content-Security-Policy', 'sandbox');
        }

        return new Response(object.body, {
          status: 200,
          headers,
        });
      },
    },
  },
});
