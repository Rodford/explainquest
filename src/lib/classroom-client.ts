// EXQ-123/125: client for the instructor and student class-material journeys.
// makeMockClassroom drives the prototype (EXQ-123) with in-memory data;
// realClassroomClient (EXQ-125) talks to the EXQ-124 routes. Both satisfy the
// same ClassroomClient interface, so the screens don't change between them.
// Types mirror the real contract in classes.server.ts (ClassRecord,
// ClassMaterial). Access denial matches checkInstructorGrant's 403 "Instructor
// access is required.".

export type ClassRole = "instructor" | "student";

export type ClientClass = {
  id: string;
  name: string;
};

export type ClientClassMaterial = {
  id: string;
  classId: string;
  title: string;
  content: string;
  updatedAt: string;
};

export type ClassroomErrorKind =
  | "accessDenied"
  | "notFound"
  | "saveFailure"
  | "loadFailure"
  | "unknown";

export type ClassroomError = { ok: false; kind: ClassroomErrorKind; message: string };
export type ClassroomResult<T> = ({ ok: true } & T) | ClassroomError;

export type MaterialDraft = { title: string; content: string };

export type ClassroomClient = {
  listClasses(): Promise<ClassroomResult<{ classes: ClientClass[] }>>;
  listMaterials(classId: string): Promise<ClassroomResult<{ materials: ClientClassMaterial[] }>>;
  getMaterial(classId: string, materialId: string): Promise<ClassroomResult<{ material: ClientClassMaterial }>>;
  createMaterial(classId: string, draft: MaterialDraft): Promise<ClassroomResult<{ material: ClientClassMaterial }>>;
  updateMaterial(classId: string, materialId: string, patch: Partial<MaterialDraft>): Promise<ClassroomResult<{ material: ClientClassMaterial }>>;
};

export type ClassroomScenario =
  | "instructor"
  | "instructorEmpty"
  | "instructorAccessDenied"
  | "instructorSaveFailure"
  | "instructorLoadFailure"
  | "student"
  | "studentEmpty";

// Demo-only. Drives the prototype screens so the flow can be built and reviewed
// before the real class/material services (classes.server.ts) are wired in.
export function makeMockClassroom(scenario: ClassroomScenario = "instructor", delayMs = 300): ClassroomClient {
  let nextId = 300;
  const id = () => `cm${nextId++}`;

  const hasClasses = scenario !== "instructorAccessDenied";
  const seededMaterials = scenario !== "instructorEmpty" && scenario !== "studentEmpty";

  const classes: ClientClass[] = !hasClasses
    ? []
    : scenario.startsWith("student")
      ? [{ id: "c1", name: "Intro to Computer Science" }]
      : [
          { id: "c1", name: "Intro to Computer Science" },
          { id: "c2", name: "Data Structures" },
        ];

  const materials: ClientClassMaterial[] = seededMaterials
    ? [
        { id: "cm1", classId: "c1", title: "Welcome and syllabus", content: "How this class works, what to expect, and how explanations are graded.", updatedAt: "2026-12-01T00:00:00.000Z" },
        { id: "cm2", classId: "c1", title: "Big-O basics", content: "Why we measure growth rate instead of raw speed, with a few quick examples.", updatedAt: "2026-12-03T00:00:00.000Z" },
        { id: "cm3", classId: "c2", title: "Arrays vs. linked lists", content: "Trade-offs in access time, insertion cost, and memory layout.", updatedAt: "2026-12-05T00:00:00.000Z" },
      ]
    : [];

  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  const ok = <T>(value: T) => ({ ok: true, ...value } as { ok: true } & T);

  const accessDenied: ClassroomError = { ok: false, kind: "accessDenied", message: "Instructor access is required." };
  const loadFailed: ClassroomError = { ok: false, kind: "loadFailure", message: "Couldn't load this class. Try again." };
  const saveFailed: ClassroomError = { ok: false, kind: "saveFailure", message: "Couldn't save your changes. Try again." };

  return {
    async listClasses() {
      await wait();
      if (scenario === "instructorAccessDenied") return accessDenied;
      if (scenario === "instructorLoadFailure") return loadFailed;
      return ok({ classes: [...classes] });
    },
    async listMaterials(classId) {
      await wait();
      if (scenario === "instructorLoadFailure") return loadFailed;
      return ok({ materials: materials.filter((m) => m.classId === classId) });
    },
    async getMaterial(classId, materialId) {
      await wait();
      if (scenario === "instructorLoadFailure") return loadFailed;
      // Scoped by classId AND id: a material from another class is not revealed.
      const m = materials.find((x) => x.id === materialId && x.classId === classId);
      if (!m) return { ok: false, kind: "notFound", message: "That material couldn't be found." };
      return ok({ material: { ...m } });
    },
    async createMaterial(classId, draft) {
      await wait();
      if (scenario === "instructorSaveFailure") return saveFailed;
      const material: ClientClassMaterial = {
        id: id(),
        classId,
        title: draft.title.trim(),
        content: draft.content.trim(),
        updatedAt: new Date().toISOString(),
      };
      materials.push(material);
      return ok({ material });
    },
    async updateMaterial(classId, materialId, patch) {
      await wait();
      if (scenario === "instructorSaveFailure") return saveFailed;
      const m = materials.find((x) => x.id === materialId && x.classId === classId);
      if (!m) return { ok: false, kind: "notFound", message: "That material couldn't be found." };
      if (patch.title !== undefined) m.title = patch.title.trim();
      if (patch.content !== undefined) m.content = patch.content.trim();
      m.updatedAt = new Date().toISOString();
      return ok({ material: { ...m } });
    },
  };
}

// ---- Real client (EXQ-125): talks to the EXQ-124 routes ---------------------
// Pass studyFetch from auth-client as fetchImpl so the session bearer token is
// attached. Every response is normalized to one ClassroomResult.

const mapClass = (r: any): ClientClass => ({ id: String(r?.id ?? ""), name: String(r?.name ?? "") });
const mapMaterial = (r: any): ClientClassMaterial => ({
  id: String(r?.id ?? ""),
  classId: String(r?.classId ?? r?.class_id ?? ""),
  title: String(r?.title ?? ""),
  content: String(r?.content ?? ""),
  updatedAt: String(r?.updatedAt ?? r?.updated_at ?? ""),
});

const defaultMessage: Record<ClassroomErrorKind, string> = {
  accessDenied: "Instructor access is required.",
  notFound: "That class or material couldn't be found.",
  saveFailure: "Couldn't save your changes. Try again.",
  loadFailure: "Couldn't load this class. Try again.",
  unknown: "Something went wrong. Try again.",
};

async function cRequest<T>(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  fallbackKind: ClassroomErrorKind,
  map: (data: any) => T,
): Promise<ClassroomResult<T>> {
  let response: Response;
  try {
    response = await fetchImpl(url, init);
  } catch {
    return { ok: false, kind: fallbackKind, message: "Couldn't reach the server. Check your connection and try again." };
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const status = response.status;
    const kind: ClassroomErrorKind =
      status === 401 || status === 403 ? "accessDenied" :
      status === 404 ? "notFound" : fallbackKind;
    const serverMessage = (data as { error?: unknown } | null)?.error;
    return { ok: false, kind, message: typeof serverMessage === "string" ? serverMessage : defaultMessage[kind] };
  }
  return { ok: true, ...map(data) } as ClassroomResult<T>;
}

export function realClassroomClient(fetchImpl: typeof fetch = fetch): ClassroomClient {
  return {
    listClasses: () =>
      cRequest("/api/classes", { method: "GET" }, fetchImpl, "loadFailure", (d) => ({
        classes: Array.isArray(d) ? d.map(mapClass) : [],
      })),
    listMaterials: (classId) =>
      cRequest(`/api/classes/${encodeURIComponent(classId)}/materials`, { method: "GET" }, fetchImpl, "loadFailure", (d) => ({
        materials: Array.isArray(d) ? d.map(mapMaterial) : [],
      })),
    getMaterial: (classId, materialId) =>
      cRequest(
        `/api/classes/${encodeURIComponent(classId)}/materials/${encodeURIComponent(materialId)}`,
        { method: "GET" },
        fetchImpl,
        "loadFailure",
        (d) => ({ material: mapMaterial(d) }),
      ),
    createMaterial: (classId, draft) =>
      cRequest(
        `/api/classes/${encodeURIComponent(classId)}/materials`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) },
        fetchImpl,
        "saveFailure",
        (d) => ({ material: mapMaterial(d) }),
      ),
    updateMaterial: (classId, materialId, patch) =>
      cRequest(
        `/api/classes/${encodeURIComponent(classId)}/materials/${encodeURIComponent(materialId)}`,
        { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) },
        fetchImpl,
        "saveFailure",
        (d) => ({ material: mapMaterial(d) }),
      ),
  };
}