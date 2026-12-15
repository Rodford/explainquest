import { beforeEach, describe, it, expect, vi } from "vitest";

const h = vi.hoisted(() => ({
  svc: {
    listSubjects: vi.fn(),
    getSubject: vi.fn(),
    createSubject: vi.fn(),
    updateSubject: vi.fn(),
    deleteSubject: vi.fn(),
    listTopics: vi.fn(),
    getTopic: vi.fn(),
    createTopic: vi.fn(),
    updateTopic: vi.fn(),
    deleteTopic: vi.fn(),
  },
  owned: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/materials.server", () => ({ ownedMaterials: h.owned }));
vi.mock("@/lib/supabase.server", () => ({ authenticate: vi.fn(), admin: vi.fn() }));
vi.mock("@/lib/topic-deletion", () => ({ deletionConfirmation: {}, topicDeletion: vi.fn() }));

import { HttpError } from "../src/lib/http";
import { GET as subjectsGET, POST as subjectsPOST } from "../src/app/api/subjects/route";
import { GET as subjectGET, PATCH as subjectPATCH, DELETE as subjectDELETE } from "../src/app/api/subjects/[id]/route";
import { GET as topicsGET, POST as topicsPOST } from "../src/app/api/topics/route";
import { PATCH as topicPATCH } from "../src/app/api/topics/[id]/route";

const subject = { id: "s1", user_id: "u1", name: "Math", created_at: "", updated_at: "" };
const topic = { id: "t1", user_id: "u1", subject_id: "s1", title: "Loops", created_at: "", updated_at: "" };
const TUUID = "11111111-1111-4111-8111-111111111111";

const jsonReq = (url: string, method: string, body: unknown) =>
  new Request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const getReq = (url: string) => new Request(url, { method: "GET" });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  vi.resetAllMocks();
  h.owned.mockResolvedValue(h.svc);
  h.svc.listSubjects.mockResolvedValue([subject]);
  h.svc.getSubject.mockResolvedValue(subject);
  h.svc.createSubject.mockResolvedValue(subject);
  h.svc.updateSubject.mockResolvedValue({ ...subject, name: "Science" });
  h.svc.deleteSubject.mockResolvedValue({ id: "s1" });
  h.svc.listTopics.mockResolvedValue([topic]);
  h.svc.createTopic.mockResolvedValue(topic);
  h.svc.updateTopic.mockResolvedValue({ ...topic, title: "While loops" });
});

describe("subjects routes", () => {
  it("GET lists the caller's subjects without caching", async () => {
    const res = await subjectsGET(getReq("http://localhost/api/subjects"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([subject]);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("POST creates a subject (201) and forwards the body to the service", async () => {
    const res = await subjectsPOST(jsonReq("http://localhost/api/subjects", "POST", { name: "Math" }));
    expect(res.status).toBe(201);
    expect(h.svc.createSubject).toHaveBeenCalledWith({ name: "Math" });
  });

  it("POST rejects a non-JSON body (400) and never calls the service", async () => {
    const res = await subjectsPOST(new Request("http://localhost/api/subjects", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "x" }));
    expect(res.status).toBe(400);
    expect(h.svc.createSubject).not.toHaveBeenCalled();
  });

  it("POST returns 401 when unauthenticated and never calls the service", async () => {
    h.owned.mockRejectedValueOnce(new HttpError(401, "Sign in."));
    const res = await subjectsPOST(jsonReq("http://localhost/api/subjects", "POST", { name: "Math" }));
    expect(res.status).toBe(401);
    expect(h.svc.createSubject).not.toHaveBeenCalled();
  });

  it("GET [id] retrieves a subject and maps a missing record to 404", async () => {
    expect((await subjectGET(getReq("http://localhost/api/subjects/s1"), ctx("s1"))).status).toBe(200);
    h.svc.getSubject.mockRejectedValueOnce(new HttpError(404, "Material not found or unavailable."));
    expect((await subjectGET(getReq("http://localhost/api/subjects/missing"), ctx("missing"))).status).toBe(404);
  });

  it("PATCH [id] updates a subject by id", async () => {
    const res = await subjectPATCH(jsonReq("http://localhost/api/subjects/s1", "PATCH", { name: "Science" }), ctx("s1"));
    expect(res.status).toBe(200);
    expect(h.svc.updateSubject).toHaveBeenCalledWith("s1", { name: "Science" });
  });

  it("DELETE [id] deletes a subject by id", async () => {
    const res = await subjectDELETE(new Request("http://localhost/api/subjects/s1", { method: "DELETE" }), ctx("s1"));
    expect(res.status).toBe(200);
    expect(h.svc.deleteSubject).toHaveBeenCalledWith("s1");
    expect(await res.json()).toEqual({ id: "s1" });
  });
});

describe("topics routes", () => {
  it("GET requires a valid subjectId query (400), otherwise lists that subject's topics", async () => {
    expect((await topicsGET(getReq("http://localhost/api/topics"))).status).toBe(400);
    expect(h.svc.listTopics).not.toHaveBeenCalled();

    const res = await topicsGET(getReq(`http://localhost/api/topics?subjectId=${TUUID}`));
    expect(res.status).toBe(200);
    expect(h.svc.listTopics).toHaveBeenCalledWith(TUUID);
  });

  it("POST creates a topic (201) and forwards the body to the service", async () => {
    const res = await topicsPOST(jsonReq("http://localhost/api/topics", "POST", { subjectId: "s1", title: "Loops" }));
    expect(res.status).toBe(201);
    expect(h.svc.createTopic).toHaveBeenCalledWith({ subjectId: "s1", title: "Loops" });
  });

  it("PATCH [id] updates a topic by id", async () => {
    const res = await topicPATCH(jsonReq(`http://localhost/api/topics/${TUUID}`, "PATCH", { title: "While loops" }), ctx(TUUID));
    expect(res.status).toBe(200);
    expect(h.svc.updateTopic).toHaveBeenCalledWith(TUUID, { title: "While loops" });
  });
});