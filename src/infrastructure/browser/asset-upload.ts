import {
  bytesToHex,
  formatBytes,
  getImageMimeType,
  isSupportedImageMimeType,
  MAX_IMAGE_ASSET_BYTES,
} from '../../domain/services/asset-utils';

export interface UploadedAssetResult {
  readonly key: string;
  readonly url: string;
  readonly filename: string;
  readonly contentType: string;
  readonly size: number;
  readonly deduplicated?: boolean;
}

const MAX_UPLOAD_RETRIES = 2;

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function computeFileSha256(file: File | Blob): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return null;
  }
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return bytesToHex(new Uint8Array(digest));
}

export async function uploadImageAsset(
  file: File | Blob,
  filename?: string,
): Promise<UploadedAssetResult> {
  const resolvedName =
    filename ?? (file instanceof File ? file.name : 'pasted-image.png');

  if (file.size === 0) {
    throw new Error(`"${resolvedName}" is empty.`);
  }
  if (file.size > MAX_IMAGE_ASSET_BYTES) {
    throw new Error(
      `"${resolvedName}" (${formatBytes(file.size)}) exceeds the 1 MB image size limit.`,
    );
  }

  const mimeType = file.type || getImageMimeType(resolvedName) || '';
  if (!isSupportedImageMimeType(mimeType)) {
    throw new Error(
      `"${resolvedName}" is not a supported image format (PNG, JPG, GIF, WebP, SVG, AVIF).`,
    );
  }

  const sha256 = await computeFileSha256(file);

  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= MAX_UPLOAD_RETRIES; attempt++) {
    try {
      const formData = new FormData();
      formData.append('file', file, resolvedName);
      if (sha256) {
        formData.append('sha256', sha256);
      }

      const response = await fetch('/api/assets/upload', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        return (await response.json()) as UploadedAssetResult;
      }

      let errorMessage = `Image upload failed (${response.status}).`;
      try {
        const payload = (await response.json()) as { error?: string };
        if (payload?.error) {
          errorMessage = payload.error;
        }
      } catch {
        // Ignore JSON parse errors on non-JSON error responses
      }

      const err = new Error(errorMessage);
      if (!isRetryableStatus(response.status) || attempt === MAX_UPLOAD_RETRIES) {
        throw err;
      }
      lastError = err;
    } catch (err: unknown) {
      const normalizedErr =
        err instanceof Error ? err : new Error('Network error while uploading image.');
      // Only retry network TypeError or retryable server errors
      const isNetworkError = err instanceof TypeError;
      if (!isNetworkError && normalizedErr !== lastError) {
        throw normalizedErr;
      }
      if (attempt === MAX_UPLOAD_RETRIES) {
        throw normalizedErr;
      }
      lastError = normalizedErr;
    }

    await sleep(350 * (attempt + 1));
  }

  throw lastError ?? new Error('Image upload failed.');
}
