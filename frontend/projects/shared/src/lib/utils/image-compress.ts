export interface CompressImageResult {
  file: File;
  compressed: boolean;
  originalBytes: number;
  finalBytes: number;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Automatically resizes and compresses large images to stay safely below the server limit
 * while preserving transparency (via WebP).
 */
export async function compressImageIfNeeded(
  file: File,
  options: { maxBytes?: number; maxDimension?: number; optimizeAboveBytes?: number } = {},
): Promise<CompressImageResult> {
  const maxBytes = options.maxBytes ?? 3.5 * 1024 * 1024; // safely under 4 MB
  const optimizeAboveBytes = options.optimizeAboveBytes ?? 1.2 * 1024 * 1024;
  const maxDimension = options.maxDimension ?? 1600;
  const originalBytes = file.size;

  if (!file.type.startsWith('image/') || originalBytes <= optimizeAboveBytes) {
    return { file, compressed: false, originalBytes, finalBytes: originalBytes };
  }

  let bitmap: ImageBitmap | HTMLImageElement;
  let revokeUrl: string | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
    } else {
      revokeUrl = URL.createObjectURL(file);
      bitmap = await loadHtmlImage(revokeUrl);
    }
  } catch {
    return { file, compressed: false, originalBytes, finalBytes: originalBytes };
  }

  try {
    const srcW = bitmap.width;
    const srcH = bitmap.height;
    const initialScale = Math.min(1, maxDimension / Math.max(srcW, srcH, 1));
    let targetW = Math.max(1, Math.round(srcW * initialScale));
    let targetH = Math.max(1, Math.round(srcH * initialScale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { file, compressed: false, originalBytes, finalBytes: originalBytes };
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    const isJpeg = file.type === 'image/jpeg' || file.type === 'image/jpg';
    const preferredMime = isJpeg ? 'image/jpeg' : 'image/webp';
    const ext = preferredMime === 'image/jpeg' ? 'jpg' : 'webp';

    const qualities = [0.88, 0.78, 0.68, 0.56, 0.44];
    let bestBlob: Blob | null = null;

    for (let pass = 0; pass < 3; pass++) {
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);

      for (const q of qualities) {
        const blob = await canvasToBlob(canvas, preferredMime, q);
        if (!blob) continue;
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
        }
        if (blob.size <= maxBytes) {
          const outFile = new File([blob], `${baseName}.${ext}`, {
            type: blob.type || preferredMime,
            lastModified: Date.now(),
          });
          return {
            file: outFile,
            compressed: true,
            originalBytes,
            finalBytes: outFile.size,
          };
        }
      }

      // If still larger than maxBytes, reduce dimensions further and retry
      targetW = Math.max(320, Math.round(targetW * 0.72));
      targetH = Math.max(320, Math.round(targetH * 0.72));
    }

    if (bestBlob && bestBlob.size < originalBytes) {
      const outFile = new File([bestBlob], `${baseName}.${ext}`, {
        type: bestBlob.type || preferredMime,
        lastModified: Date.now(),
      });
      return {
        file: outFile,
        compressed: true,
        originalBytes,
        finalBytes: outFile.size,
      };
    }

    return { file, compressed: false, originalBytes, finalBytes: originalBytes };
  } finally {
    if ('close' in bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
    if (revokeUrl) {
      URL.revokeObjectURL(revokeUrl);
    }
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}
