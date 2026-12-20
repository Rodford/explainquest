import { beforeEach, describe, it, expect, vi } from "vitest";

const h = vi.hoisted(() => ({
  svc: {
    listClasses: vi.fn(),
    listMaterials: vi.fn(),
    createMaterial: vi.fn(),
    updateMaterial: vi.fn(),
  },
  service: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/classes.server", () => ({ classService: h.service }));

import { HttpError } from "../src/lib/http";
import { GET as classesGET } from "../src/app/api/classes/route";
import { GET as materialsGET, POST as materialsPOST } from "../src/app/api/classes/[classId]/materials/route";
import { GET as materialGET, PATCH as materialPATCH } from "../src/app/api/classes/[classId]/materials/[materialId]/route";

const klass = { id: "c1", name: "Intro to Computer Science" };
const material = { id: "m1", classId: "c1", title: "Welcome", content: "Body text", updatedAt: "2026-12-01T00:00:00.000Z" };

const jsonReq = (url: string, method: string, body: unknown) =>
  new Request(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const getReq = (url: string) => new Request(url, { method: "GET" });
const classCtx = (classId: string) => ({ params: Promise.resolve({ classId }) });
const materialCtx = (classId: string, materialId: string) => ({ params: Promise.resolve({ classId, materialId }) });

beforeEach(() => {
  vi.resetAllMocks();
  h.service.mockResolvedValue(h.svc);
  h.svc.listClasses.mockResolvedValue([klass]);
  h.svc.listMaterials.mockResolvedValue([material]);
  h.svc.createMaterial.mockResolvedValue(material);
  h.svc.updateMaterial.mockResolvedValue({ ...material, title: "Updated" });
});

describe("classes route", () => {
  it("GET lists accessible classes without caching", async () => {
    const res = await classesGET(getReq("http://localhost/api/classes"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([klass]);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("GET returns 401 when unauthenticated", async () => {
    h.service.mockRejectedValueOnce(new HttpError(401, "Sign in to continue."));
    const res = await classesGET(getReq("http://localhost/api/classes"));
    expect(res.status).toBe(401);
    expect(h.svc.listClasses).not.toHaveBeenCalled();
  });
});

describe("class materials collection route", () => {
  it("GET lists a class's materials", async () => {
    const res = await materialsGET(getReq("http://localhost/api/classes/c1/materials"), classCtx("c1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([material]);
    expect(h.svc.listMaterials).toHaveBeenCalledWith("c1");
  });

  it("POST creates a material (201) and forwards the body to the service", async () => {
    const res = await materialsPOST(jsonReq("http://localhost/api/classes/c1/materials", "POST", { title: "Welcome", content: "Body text" }), classCtx("c1"));
    expect(res.status).toBe(201);
    expect(h.svc.createMaterial).toHaveBeenCalledWith("c1", { title: "Welcome", content: "Body text" });
  });

  it("POST rejects a non-JSON body (400) and never calls the service", async () => {
    const res = await materialsPOST(
      new Request("http://localhost/api/classes/c1/materials", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "x" }),
      classCtx("c1"),
    );
    expect(res.status).toBe(400);
    expect(h.svc.createMaterial).not.toHaveBeenCalled();
  });

  it("POST surfaces a service validation error (400)", async () => {
    h.svc.createMaterial.mockRejectedValueOnce(new HttpError(400, "Check the required fields and identifiers."));
    const res = await materialsPOST(jsonReq("http://localhost/api/classes/c1/materials", "POST", { title: "" }), classCtx("c1"));
    expect(res.status).toBe(400);
  });

  it("POST returns 401 when unauthenticated and never calls the service", async () => {
    h.service.mockRejectedValueOnce(new HttpError(401, "Sign in to continue."));
    const res = await materialsPOST(jsonReq("http://localhost/api/classes/c1/materials", "POST", { title: "Welcome", content: "Body" }), classCtx("c1"));
    expect(res.status).toBe(401);
    expect(h.svc.createMaterial).not.toHaveBeenCalled();
  });

  it("POST surfaces a 403 when the caller does not own the class (cross-class write)", async () => {
    h.svc.createMaterial.mockRejectedValueOnce(new HttpError(403, "Only the instructor can manage this class."));
    const res = await materialsPOST(jsonReq("http://localhost/api/classes/c2/materials", "POST", { title: "Welcome", content: "Body" }), classCtx("c2"));
    expect(res.status).toBe(403);
  });
});

describe("single class material route", () => {
  it("GET reads one material by id", async () => {
    const res = await materialGET(getReq("http://localhost/api/classes/c1/materials/m1"), materialCtx("c1", "m1"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(material);
  });

  it("GET returns 404 when the material is not in the class", async () => {
    const res = await materialGET(getReq("http://localhost/api/classes/c1/materials/nope"), materialCtx("c1", "nope"));
    expect(res.status).toBe(404);
  });

  it("GET returns 404 for a class the caller cannot see (cross-class read)", async () => {
    h.svc.listMaterials.mockRejectedValueOnce(new HttpError(404, "Class or material unavailable."));
    const res = await materialGET(getReq("http://localhost/api/classes/c9/materials/m1"), materialCtx("c9", "m1"));
    expect(res.status).toBe(404);
  });

  it("PATCH updates a material and forwards ids + body to the service", async () => {
    const res = await materialPATCH(jsonReq("http://localhost/api/classes/c1/materials/m1", "PATCH", { title: "Updated" }), materialCtx("c1", "m1"));
    expect(res.status).toBe(200);
    expect(h.svc.updateMaterial).toHaveBeenCalledWith("c1", "m1", { title: "Updated" });
  });

  it("PATCH surfaces a 403 when the caller does not own the class (cross-class write)", async () => {
    h.svc.updateMaterial.mockRejectedValueOnce(new HttpError(403, "Only the instructor can manage this class."));
    const res = await materialPATCH(jsonReq("http://localhost/api/classes/c2/materials/m1", "PATCH", { title: "Updated" }), materialCtx("c2", "m1"));
    expect(res.status).toBe(403);
  });
});