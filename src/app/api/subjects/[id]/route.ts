import { z } from "zod";
import { ownedMaterials } from "@/lib/materials.server";
import { parseBody, errorResponse } from "@/lib/http";

// EXQ-106: a single subject. The service validates the id and maps missing or
// unauthorized records to documented statuses (404/409/400).
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const materials = await ownedMaterials(request);
    const subject = await materials.getSubject(id);
    return Response.json(subject, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const materials = await ownedMaterials(request);
    const body = await parseBody(request, z.unknown());
    const subject = await materials.updateSubject(id, body);
    return Response.json(subject, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const materials = await ownedMaterials(request);
    const result = await materials.deleteSubject(id);
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}