const MAX_UPLOAD_BYTES = 1_300_000;
/** Largest edge and JPEG quality to try, from best to smallest. */
const SHRINK_STEPS: readonly (readonly [number, number])[] = [
  [1600, 0.8],
  [1200, 0.65],
  [900, 0.5],
];

const canvasToBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => {
    canvas.toBlob(resolve, "image/jpeg", quality);
  });

/**
 * Phone photos are several MB, but the server accepts about 1.4 MB, so photos are re-saved as
 * smaller JPEGs first. Anything that is not a photo (or cannot be shrunk) is returned unchanged.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || typeof createImageBitmap === "undefined") {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    for (const [longestEdge, quality] of SHRINK_STEPS) {
      const scale = Math.min(1, longestEdge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await canvasToBlob(canvas, quality);
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        return new File([blob], `${file.name.replace(/\.\w+$/, "")}.jpg`, { type: "image/jpeg" });
      }
    }
  } catch {
    /* fall through and upload the original; the server will say if it is too big */
  }
  return file;
}

/** Hands a downloaded file to the browser: opened in a tab if it can show it, otherwise saved. */
export function deliverBlob(blob: Blob, filename: string, options: { open?: boolean } = {}): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  if (options.open) {
    link.target = "_blank";
    link.rel = "noopener";
    if (!/^image\/|pdf/.test(blob.type)) link.download = filename;
  } else {
    link.download = filename;
  }
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}
