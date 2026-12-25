/**
 * Compresses and optimizes uploaded JPG/JPEG/PNG/WEBP hall photographs so each
 * photo stays strictly below Firestore's 1 MiB document size limit (targeting <= 700 KB data URL).
 */
const MAX_DATA_URL_LENGTH = 780000;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Invalid or corrupted image file.'));
    img.src = src;
  });
}

export async function processImageFile(file: File): Promise<{
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
}> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);

  const normalizedMime: 'image/jpeg' | 'image/png' | 'image/webp' =
    file.type === 'image/png'
      ? 'image/png'
      : file.type === 'image/webp'
      ? 'image/webp'
      : 'image/jpeg';

  // If already compact enough and reasonable resolution, keep crisp original
  if (
    rawDataUrl.length <= MAX_DATA_URL_LENGTH &&
    img.naturalWidth <= 1400 &&
    img.naturalHeight <= 1400
  ) {
    return {
      dataUrl: rawDataUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
      sizeBytes: Math.max(1, file.size),
      mimeType: normalizedMime,
    };
  }

  // Otherwise iteratively compress via canvas into WebP/JPEG to guarantee cloud document compliance
  const outMime: 'image/jpeg' | 'image/webp' =
    file.type === 'image/png' || file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';

  const maxDims = [1280, 1024, 860, 720];
  const qualities = [0.82, 0.72, 0.62, 0.5];

  for (const maxDim of maxDims) {
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(img, 0, 0, w, h);

    for (const q of qualities) {
      const candidate = canvas.toDataURL(outMime, q);
      if (candidate.length <= MAX_DATA_URL_LENGTH) {
        return {
          dataUrl: candidate,
          width: w,
          height: h,
          sizeBytes: Math.max(1, Math.round((candidate.length * 3) / 4)),
          mimeType: outMime,
        };
      }
    }
  }

  throw new Error('Image is too complex to optimize under cloud storage limits. Please choose a smaller photo.');
}
