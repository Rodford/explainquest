import { z } from "zod";
import { classService } from "@/lib/classes.server";
import { parseBody, errorResponse } from "@/lib/http";

// EXQ-124: materials in one class. GET lists them (visible to the owner and
// enrolled students); POST creates one (classService enforces instructor
// ownership of the class). Identity comes from the verified session, never the
// request body. The service validates the body, so handlers stay thin.
type Context = { params: Promise<{ classId: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { classId } = await context.params;
    const classes = await classService(request);
    const materials = await classes.listMaterials(classId);
    return Response.json(materials, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { classId } = await context.params;
    const classes = await classService(request);
    const body = await parseBody(request, z.unknown());
    const material = await classes.createMaterial(classId, body);
    return Response.json(material, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}