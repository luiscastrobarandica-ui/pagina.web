/**
 * Reads an image file and downsizes it so it fits comfortably in localStorage.
 * PNG keeps transparency (important for DTF art); photos become JPEG.
 */
export function readImageFile(file: File, maxSide = 1000, keepAlpha = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const src = reader.result as string;
      if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
        resolve(src);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const alpha = keepAlpha || file.type === 'image/png' || file.type === 'image/webp';
        const out = alpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85);
        resolve(out.length < src.length || ratio < 1 ? out : src);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
