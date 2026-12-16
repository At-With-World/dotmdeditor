import {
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

  const formData = new FormData();
  formData.append('file', file, resolvedName);

  const response = await fetch('/api/assets/upload', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let errorMessage = `Image upload failed (${response.status}).`;
    try {
      const payload = (await response.json()) as { error?: string };
      if (payload?.error) {
        errorMessage = payload.error;
      }
    } catch {
      // Ignore JSON parse errors on non-JSON error responses
    }
    throw new Error(errorMessage);
  }

  return (await response.json()) as UploadedAssetResult;
}
