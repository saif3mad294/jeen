// Decode and re-encode public product photographs. Alpha is preserved on rack cutouts.
export async function prepareMedia(input: File) {
  if (input.type.startsWith("video/")) {
    if (
      !["video/mp4", "video/webm"].includes(input.type) ||
      input.size > 30 * 1024 * 1024
    )
      throw Error("Use MP4 or WebM under 30 MB");
    return input;
  }
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(input.type) ||
    input.size > 16 * 1024 * 1024
  )
    throw Error("Use a JPEG, PNG or WebP under 16 MB");
  const image = await createImageBitmap(input);
  try {
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error("Image conversion unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Image conversion failed"))),
        "image/webp",
        0.86,
      ),
    );
    return new File([blob], input.name.replace(/\.[^.]+$/, "") + ".webp", {
      type: blob.type,
    });
  } finally {
    image.close();
  }
}
