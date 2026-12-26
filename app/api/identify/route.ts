import { identifyItem } from "@/lib/identify";

export async function POST(request: Request) {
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
