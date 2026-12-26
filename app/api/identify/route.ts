import { identifyItem } from "@/lib/identify";
import { MAX_IMAGE_CHARS, MAX_IMAGES } from "@/lib/images";

const MAX_BODY_CHARS = MAX_IMAGES * MAX_IMAGE_CHARS + 50_000;

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_CHARS) {
    return Response.json(
      { ok: false, error: "That photo payload is too large." },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Send JSON with an images array." }, { status: 400 });
  }

  const images =
    body && typeof body === "object" && "images" in body
      ? (body as { images: unknown }).images
      : undefined;
  const forceDemo =
    body && typeof body === "object" && "demo" in body
      ? Boolean((body as { demo?: unknown }).demo)
      : false;

  const outcome = await identifyItem(images, { forceDemo });
  if (!outcome.ok) {
    return Response.json(outcome, { status: outcome.status });
  }
  return Response.json(outcome);
}
