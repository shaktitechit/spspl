const COMPRESSIBLE_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_DIMENSION = 1920;
const QUALITY = 0.82;

export interface CompressionResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  compressed: boolean;
}

/**
 * Client-side pre-upload compressor layer.
 * Resizes and compresses JPEG/PNG/WebP images in-browser via Canvas before upload.
 * Preserves GIFs, videos, audio, and documents untouched.
 */
export async function compressBeforeUpload(file: File): Promise<CompressionResult> {
  const originalSize = file.size;
  const mime = (file.type || "").toLowerCase();

  if (
    typeof window === "undefined" ||
    !COMPRESSIBLE_IMAGE_TYPES.has(mime) ||
    typeof createImageBitmap !== "function"
  ) {
    return { file, originalSize, compressedSize: originalSize, compressed: false };
  }

  try {
    const bitmap = await createImageBitmap(file);
    let { width, height } = bitmap;

    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return { file, originalSize, compressedSize: originalSize, compressed: false };
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const targetMime = mime === "image/png" ? "image/png" : "image/webp";
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, targetMime, QUALITY)
    );

    if (blob && blob.size < originalSize) {
      const ext = targetMime === "image/png" ? "png" : "webp";
      const baseName = file.name.replace(/\.[^.]+$/, "");
      const compressedFile = new File([blob], `${baseName}.${ext}`, {
        type: targetMime,
        lastModified: file.lastModified,
      });
      return {
        file: compressedFile,
        originalSize,
        compressedSize: compressedFile.size,
        compressed: true,
      };
    }
  } catch {
    // Fall back to original file if canvas/bitmap fails
  }

  return { file, originalSize, compressedSize: originalSize, compressed: false };
}
