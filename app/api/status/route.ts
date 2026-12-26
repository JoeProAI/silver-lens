import { publicCatalogStatus } from "@/lib/catalog";
import { publicVisionStatus } from "@/lib/config";

export async function GET() {
  return Response.json({
    ...publicVisionStatus(),
    catalog: publicCatalogStatus(),
  });
}
