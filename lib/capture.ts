const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.84;

export type AngleShot = {
  id: string;
  dataUrl: string;
  label: string;
};

export function nextAngleLabel(count: number): string {
  const labels = ["Front", "Marking close-up", "Back", "Side", "Detail", "Extra angle"];
  return labels[count] ?? `Angle ${count + 1}`;
}

function canvasToJpeg(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

function fitSize(width: number, height: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= MAX_EDGE) {
    return { width, height };
  }
  const scale = MAX_EDGE / longest;
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
  };
}

export function grabVideoFrame(video: HTMLVideoElement): string {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error("The camera has not produced a frame yet.");
  }
  const size = fitSize(video.videoWidth, video.videoHeight);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("This browser could not open a drawing canvas.");
  }
  context.drawImage(video, 0, 0, size.width, size.height);
  return canvasToJpeg(canvas);
}

export async function fileToJpegDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose a photo file, not another document.");
  }

  const bitmap = await createImageBitmap(file);
  const size = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("This browser could not open a drawing canvas.");
  }
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return canvasToJpeg(canvas);
}

export function makeShotId(): string {
  return `shot-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}
