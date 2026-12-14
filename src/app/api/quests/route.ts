import { admin, authenticate } from "@/lib/supabase.server";
import { errorResponse, HttpError } from "@/lib/http";
import { uuid } from "@/lib/validation";
import type { QuestDay } from "@/lib/quests";

// First visit can persist today's assignments, so this is a POST.
export async function POST(request: Request) {
  try {
    const { userId, client } = await authenticate(request);
    const params = new URL(request.url).searchParams;
    const questId = params.get("quest");
    if ([...params.keys()].some(key => key !== "quest") || params.getAll("quest").length > 1 ||
        (questId !== null && !uuid.safeParse(questId).success)) {
      throw new HttpError(400, "Invalid quest selection.");
    }
    const { data, error } = await admin().rpc("daily_quests", { p_user_id: userId });
    if (error) throw error;
    const day: QuestDay = data;
    if (questId) {
      const selected = day.quests.find(q => q.id === questId);
      if (!selected) throw new HttpError(404, "This quest is unavailable today.");
      const notes = await client.from("reference_notes").select("content")
        .eq("user_id", userId).eq("topic_id", selected.topicId).maybeSingle();
      if (notes.error) throw notes.error;
      day.referenceNotes = notes.data?.content ?? "";
    }
    return Response.json(day, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
