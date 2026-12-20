import { classService } from "@/lib/classes.server";
import { errorResponse } from "@/lib/http";

// EXQ-124: accessible classes for the signed-in user. Thin handler over
// classService, which takes identity from the verified session and applies
// visibility (instructors see owned classes, students see classes they are a
// member of) through the session-scoped client.
export async function GET(request: Request) {
  try {
    const classes = await classService(request);
    const list = await classes.listClasses();
    return Response.json(list, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}