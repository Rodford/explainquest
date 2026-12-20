import { z } from "zod";
import { classService } from "@/lib/classes.server";
import { parseBody, errorResponse, HttpError } from "@/lib/http";

// EXQ-124: a single class material. GET reads one; PATCH updates it (classService
// enforces instructor ownership). classService has no single-material getter, so
// the read reuses listMaterials (which already enforces class visibility) and
// selects by id, rather than adding a database query here, which the card's
// boundary forbids (no duplicate database-service layer). Flagged to Rodney as a
// possible contract gap in docs/EXQ-124-CLASS-API.md.
type Context = { params: Promise<{ classId: string; materialId: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { classId, materialId } = await context.params;
    const classes = await classService(request);
    const materials = await classes.listMaterials(classId);
    const material = materials.find((m) => m.id === materialId);
    if (!material) throw new HttpError(404, "Class or material unavailable.");
    return Response.json(material, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { classId, materialId } = await context.params;
    const classes = await classService(request);
    const body = await parseBody(request, z.unknown());
    const material = await classes.updateMaterial(classId, materialId, body);
    return Response.json(material, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}