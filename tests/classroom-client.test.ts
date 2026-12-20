import { describe, it, expect, vi } from "vitest";
import { makeMockClassroom, realClassroomClient } from "../src/lib/classroom-client";

describe("makeMockClassroom", () => {
  it("lists provisioned classes for the instructor scenario", async () => {
    const res = await makeMockClassroom("instructor", 0).listClasses();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.classes.length).toBe(2);
  });

  it("lists a single enrolled class for the student scenario", async () => {
    const res = await makeMockClassroom("student", 0).listClasses();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.classes.map((c) => c.id)).toEqual(["c1"]);
  });

  it("returns access denied for the access-denied scenario", async () => {
    const res = await makeMockClassroom("instructorAccessDenied", 0).listClasses();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("accessDenied");
  });

  it("returns a load failure for the load-failure scenario", async () => {
    const res = await makeMockClassroom("instructorLoadFailure", 0).listClasses();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("loadFailure");
  });

  it("returns no material for an empty class", async () => {
    const res = await makeMockClassroom("instructorEmpty", 0).listMaterials("c1");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.materials).toEqual([]);
  });

  it("creates material and includes it on the next listing", async () => {
    const client = makeMockClassroom("instructor", 0);
    const created = await client.createMaterial("c1", { title: "New note", content: "Body text" });
    expect(created.ok).toBe(true);

    const listed = await client.listMaterials("c1");
    expect(listed.ok).toBe(true);
    if (listed.ok) expect(listed.materials.some((m) => m.title === "New note")).toBe(true);
  });

  it("returns a save failure when saving is configured to fail", async () => {
    const res = await makeMockClassroom("instructorSaveFailure", 0).createMaterial("c1", { title: "x", content: "y" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("saveFailure");
  });

  it("updates an existing material", async () => {
    const res = await makeMockClassroom("instructor", 0).updateMaterial("c1", "cm1", { title: "Renamed" });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.material.title).toBe("Renamed");
  });

  it("reports notFound when updating a missing material", async () => {
    const res = await makeMockClassroom("instructor", 0).updateMaterial("c1", "missing", { title: "x" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("notFound");
  });

  it("reads a material by id", async () => {
    const res = await makeMockClassroom("instructor", 0).getMaterial("c1", "cm1");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.material.id).toBe("cm1");
  });

  it("getMaterial does not reveal a material that belongs to another class", async () => {
    // cm1 belongs to c1; requesting it under c2 must not return it.
    const res = await makeMockClassroom("instructor", 0).getMaterial("c2", "cm1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("notFound");
  });

  it("getMaterial reports notFound for a missing id", async () => {
    const res = await makeMockClassroom("instructor", 0).getMaterial("c1", "missing");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("notFound");
  });
});

describe("realClassroomClient", () => {
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("lists classes from GET /api/classes", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => json([{ id: "c1", name: "Intro" }]));
    const res = await realClassroomClient(fetchMock).listClasses();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.classes).toEqual([{ id: "c1", name: "Intro" }]);
    expect(fetchMock).toHaveBeenCalledWith("/api/classes", { method: "GET" });
  });

  it("reads a single material from the scoped GET url", async () => {
    const material = { id: "m1", classId: "c1", title: "Welcome", content: "Body", updatedAt: "2026-12-19T00:00:00.000Z" };
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => json(material));
    const res = await realClassroomClient(fetchMock).getMaterial("c1", "m1");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.material).toEqual(material);
    expect(fetchMock).toHaveBeenCalledWith("/api/classes/c1/materials/m1", { method: "GET" });
  });

  it("maps a 404 single read to notFound (cross-class or missing id)", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      json({ error: "Class or material unavailable." }, 404));
    const res = await realClassroomClient(fetchMock).getMaterial("c2", "m1");
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("notFound");
  });

  it("creates material via POST and maps the response", async () => {
    const material = { id: "m9", classId: "c1", title: "New", content: "Body", updatedAt: "2026-12-19T00:00:00.000Z" };
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => json(material, 201));
    const res = await realClassroomClient(fetchMock).createMaterial("c1", { title: "New", content: "Body" });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.material).toEqual(material);
    expect(fetchMock).toHaveBeenCalledWith("/api/classes/c1/materials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New", content: "Body" }),
    });
  });

  it("updates material via PATCH at the nested url", async () => {
    const material = { id: "m1", classId: "c1", title: "Edited", content: "Body", updatedAt: "2026-12-19T00:00:00.000Z" };
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => json(material));
    const res = await realClassroomClient(fetchMock).updateMaterial("c1", "m1", { title: "Edited" });
    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/classes/c1/materials/m1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Edited" }),
    });
  });

  it("maps a 403 write to accessDenied", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      json({ error: "Only the instructor can manage this class." }, 403));
    const res = await realClassroomClient(fetchMock).createMaterial("c2", { title: "x", content: "y" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("accessDenied");
  });

  it("maps a 400 write to saveFailure", async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      json({ error: "Please check the highlighted fields." }, 400));
    const res = await realClassroomClient(fetchMock).createMaterial("c1", { title: "", content: "" });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.kind).toBe("saveFailure");
  });
});