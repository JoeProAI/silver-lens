export const MAX_IMAGES = 6;
export const MAX_IMAGE_CHARS = 3_500_000;

const DATA_URL = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i;

export function assertImagePayload(images: unknown): string[] {
  if (!Array.isArray(images) || images.length === 0) {
    throw new Error("Add at least one photo of the piece.");
  }
  if (images.length > MAX_IMAGES) {
    throw new Error(`Silver Lens accepts up to ${MAX_IMAGES} angles of one piece.`);
  }

  return images.map((image, index) => {
    if (typeof image !== "string" || !DATA_URL.test(image)) {
      throw new Error(`Photo ${index + 1} must be a JPEG, PNG, or WebP data URL.`);
    }
    if (image.length > MAX_IMAGE_CHARS) {
      throw new Error(`Photo ${index + 1} is too large. Crop or retake it.`);
    }
    return image;
  });
}
