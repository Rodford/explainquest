import { describe, it, expect, vi } from "vitest";
import {
  listSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  listTopics,
  createTopic,
  updateTopic,
  previewTopicDeletion,
  confirmTopicDeletion,
} from "../src/lib/materials-client";

function fetchReturning(body: unknown, status = 200) {
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
  );
}
const call = (f: ReturnType<typeof fetchReturning>) => {
  const [url, init] = f.mock.calls[0];
  return { url: String(url), init: init ?? {}, body: init?.body ? JSON.parse(init.body as string) : undefined };
};

const subjectRow = { id: "s1", user_id: "u1", name: "Math", created_at: "", updated_at: "" };
const topicRow = { id: "t1", user_id: "u1", subject_id: "s1", title: "Loops", created_at: "", updated_at: "" };

describe("materials-client requests", () => {
  it("lists subjects and maps rows to the client shape", async () => {
    const f = fetchReturning([subjectRow]);
    const res = await listSubjects(f);
    expect(call(f).url).toBe("/api/subjects");
    expect(res).toEqual({ ok: true, subjects: [{ id: "s1", name: "Math" }] });
  });

  it("creates a subject with a POST body and attaches the token", async () => {
    const f = fetchReturning(subjectRow, 201);
    const res = await createSubject("Math", f, "tok-abc");
    const c = call(f);
    expect(c.url).toBe("/api/subjects");
    expect(c.init.method).toBe("POST");
    expect(c.body).toEqual({ name: "Math" });
    expect((c.init.headers as Record<string, string>).Authorization).toBe("Bearer tok-abc");
    expect(res).toMatchObject({ ok: true, subject: { id: "s1", name: "Math" } });
  });

  it("updates a subject via PATCH", async () => {
    const f = fetchReturning({ ...subjectRow, name: "Science" });
    await updateSubject("s1", "Science", f);
    const c = call(f);
    expect(c.url).toBe("/api/subjects/s1");
    expect(c.init.method).toBe("PATCH");
    expect(c.body).toEqual({ name: "Science" });
  });

  it("deletes a subject and returns its id", async () => {
    const f = fetchReturning({ id: "s1" });
    const res = await deleteSubject("s1", f);
    expect(call(f).init.method).toBe("DELETE");
    expect(res).toEqual({ ok: true, id: "s1" });
  });

  it("lists a subject's topics via the subjectId query", async () => {
    const f = fetchReturning([topicRow]);
    const res = await listTopics("s1", f);
    expect(call(f).url).toBe("/api/topics?subjectId=s1");
    expect(res).toEqual({ ok: true, topics: [{ id: "t1", subjectId: "s1", title: "Loops" }] });
  });

  it("creates a topic under a subject", async () => {
    const f = fetchReturning(topicRow, 201);
    await createTopic("s1", "Loops", f);
    const c = call(f);
    expect(c.url).toBe("/api/topics");
    expect(c.body).toEqual({ subjectId: "s1", title: "Loops" });
  });

  it("updates a topic via PATCH", async () => {
    const f = fetchReturning({ ...topicRow, title: "While loops" });
    await updateTopic("t1", { title: "While loops" }, f);
    const c = call(f);
    expect(c.url).toBe("/api/topics/t1");
    expect(c.init.method).toBe("PATCH");
    expect(c.body).toEqual({ title: "While loops" });
  });

  it("previews a topic deletion via GET", async () => {
    const preview = { title: "Loops", notes: 1, attempts: 2, evaluations: 2, openQuests: 1, completedQuests: 1, retainedXp: 50 };
    const f = fetchReturning(preview);
    const res = await previewTopicDeletion("t1", f);
    expect(call(f).url).toBe("/api/topics/t1");
    expect(res).toEqual({ ok: true, preview });
  });

  it("confirms a topic deletion with confirm + expectedTitle", async () => {
    const f = fetchReturning({ id: "t1", deleted: true });
    await confirmTopicDeletion("t1", "Loops", f);
    const c = call(f);
    expect(c.init.method).toBe("DELETE");
    expect(c.body).toEqual({ confirm: true, expectedTitle: "Loops" });
  });
});

describe("materials-client error mapping", () => {
  it("maps 401 to unauthorized", async () => {
    const res = await listSubjects(fetchReturning({ error: "Sign in." }, 401));
    expect(res).toMatchObject({ ok: false, kind: "unauthorized" });
  });
  it("maps 404 to notFound", async () => {
    const res = await updateSubject("missing", "X", fetchReturning({ error: "nope" }, 404));
    expect(res).toMatchObject({ ok: false, kind: "notFound" });
  });
  it("maps 409 to conflict", async () => {
    const res = await confirmTopicDeletion("t1", "Stale", fetchReturning({ error: "changed" }, 409));
    expect(res).toMatchObject({ ok: false, kind: "conflict" });
  });
  it("maps a network failure to network", async () => {
    const res = await listSubjects(vi.fn(async () => { throw new Error("offline"); }));
    expect(res).toMatchObject({ ok: false, kind: "network" });
  });
});