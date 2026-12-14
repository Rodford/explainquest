import { z } from "zod";
import { ownedMaterials } from "@/lib/materials.server";
import { parseBody, errorResponse } from "@/lib/http";

// EXQ-106: subjects collection. Thin handlers over the owned-materials service,
// which captures ownership from the verified session and validates input itself.
export async function GET(request: Request) {
  try {
    const materials = await ownedMaterials(request);
    const subjects = await materials.listSubjects();
    return Response.json(subjects, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request) {
  try {
    const materials = await ownedMaterials(request);
    const body = await parseBody(request, z.unknown());
    const subject = await materials.createSubject(body);
    return Response.json(subject, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}