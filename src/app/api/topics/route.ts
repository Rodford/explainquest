import { z } from "zod";
import { ownedMaterials } from "@/lib/materials.server";
import { parseBody, errorResponse, HttpError } from "@/lib/http";
import { uuid } from "@/lib/validation";

// EXQ-106: topics collection, scoped to a subject. listTopics enforces that the
// caller owns the subject before returning its topics.
export async function GET(request: Request) {
  try {
    const materials = await ownedMaterials(request);
    const subjectId = new URL(request.url).searchParams.get("subjectId");
    const parsed = uuid.safeParse(subjectId);
    if (!parsed.success) throw new HttpError(400, "A valid subjectId query parameter is required.");
    const topics = await materials.listTopics(parsed.data);
    return Response.json(topics, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request) {
  try {
    const materials = await ownedMaterials(request);
    const body = await parseBody(request, z.unknown());
    const topic = await materials.createTopic(body);
    return Response.json(topic, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}