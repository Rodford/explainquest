import { beforeEach, expect, it, vi } from "vitest";
import { HttpError } from "@/lib/http";
import { POST } from "@/app/api/quests/route";

const { auth, rpc, query } = vi.hoisted(() => ({
  auth: vi.fn(), rpc: vi.fn(),
  query: { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: vi.fn() }
}));
vi.mock("@/lib/supabase.server", () => ({ authenticate: auth, admin: () => ({ rpc }) }));
const id = "12345678-1234-4123-8123-123456789abc";
const request = (params = "") => new Request("https://example.test/api/quests" + params, { method: "POST" });
beforeEach(() => {
  auth.mockResolvedValue({ userId: "owner", client: {from: () => query} });
  rpc.mockResolvedValue({ data: { quests: [{ id, topicId: "topic" }], xp: 50, level: 1 } });
});

it("requires a verified session and refuses caller-supplied identities or dates", async () => {
  auth.mockRejectedValueOnce(new HttpError(401,"Sign in."));
  expect((await POST(request())).status).toBe(401);
  for (const params of ["?userId=victim","?at=2099-01-01","?quest=bad","?quest="+id+"&quest="+id]) {
    expect((await POST(request(params))).status).toBe(400);
  }
  expect(rpc).not.toHaveBeenCalled();
});
it("returns only authenticated progress and owner-scoped practice notes", async () => {
  const home = await POST(request());
  expect(home.headers.get("cache-control")).toContain("no-store");
  expect(await home.json()).toMatchObject({xp:50,level:1});
  expect(rpc).toHaveBeenCalledWith("daily_quests",{p_user_id:"owner"});
  expect(query.select).not.toHaveBeenCalled();
  query.maybeSingle.mockResolvedValue({data:{content:"Saved notes"}});
  expect(await (await POST(request("?quest="+id))).json()).toMatchObject({referenceNotes:"Saved notes"});
  expect(query.eq).toHaveBeenCalledWith("user_id","owner");
  expect(query.eq).toHaveBeenCalledWith("topic_id","topic");
});
it("does not disclose other quests, notes or database errors", async () => {
  expect((await POST(request("?quest="+id.replace("abc","def")))).status).toBe(404);
  expect(query.select).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({error:new Error("private")});
  const failure = await POST(request());
  expect(failure.status).toBe(500);
  expect(await failure.text()).not.toContain("private");
});
