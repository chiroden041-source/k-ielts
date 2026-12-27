export interface CompressedImageResult {
  dataUrl: string;
  mimeType: string;
}

/**
 * Compresses and resizes an image data URL on a client-side Canvas into a compact JPEG
 * before sending it to the Gemini API, reducing upload & vision-token latency while keeping
 * the original crisp preview intact for display in the app.
 */
export function compressImageForAI(
  dataUrl: string,
  maxDim = 1024,
  quality = 0.78,
): Promise<CompressedImageResult> {
  if (!dataUrl || typeof document === 'undefined' || typeof Image === 'undefined') {
    const mimeMatch = dataUrl?.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
    return Promise.resolve({
      dataUrl: dataUrl || '',
      mimeType: mimeMatch ? mimeMatch[1] : 'image/jpeg',
    });
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const largest = Math.max(img.width, img.height, 1);
        const scale = Math.min(1, maxDim / largest);
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, mimeType: 'image/jpeg' });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve({
          dataUrl: compressed,
          mimeType: 'image/jpeg',
        });
      } catch {
        resolve({ dataUrl, mimeType: 'image/jpeg' });
      }
    };
    img.onerror = () => resolve({ dataUrl, mimeType: 'image/jpeg' });
    img.src = dataUrl;
  });
}

export async function compressImageToDataUrl(
  dataUrl: string,
  maxDim = 960,
  quality = 0.78,
): Promise<string> {
  const result = await compressImageForAI(dataUrl, maxDim, quality);
  return result.dataUrl;
}
