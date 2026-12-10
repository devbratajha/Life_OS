/**
 * Browser-side: shrinks large photos so uploads stay under the server limit
 * (Vercel Functions reject request bodies over 4.5 MB). Small images and
 * screenshots are sent untouched. Text in bills/notices stays legible at
 * 2000px+ and JPEG quality ≥ 0.6.
 */
export const RAW_IMAGE_MAX_BYTES = 30 * 1024 * 1024;

export async function prepareImage(file: File, maxBytes: number): Promise<File> {
  const target = Math.floor(maxBytes * 0.9);
  if (file.size <= target) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(
      "This photo is too large to upload and this browser can't shrink it. Try a screenshot, or a JPG/PNG under 4 MB.",
    );
  }

  let maxDim = 2560;
  let quality = 0.85;
  for (let attempt = 0; attempt < 6; attempt++) {
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#fff"; // transparent PNG areas become white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= target) {
      bitmap.close();
      const name = file.name.replace(/\.[^.]+$/, "") || "image";
      return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
    }
    maxDim = Math.round(maxDim * 0.8);
    quality = Math.max(0.6, quality - 0.07);
  }
  bitmap.close();
  throw new Error("Couldn't shrink this image enough to upload. Try a screenshot or a smaller photo.");
}
