// EXQ-123: fixture-backed client for the instructor and student class-material
// journeys. Prototype only — no network calls, nothing is persisted. Types mirror
// the real contract in classes.server.ts (ClassRecord, ClassMaterial) so a real
// client can be dropped in later. Access denial matches checkInstructorGrant's
// 403 "Instructor access is required.".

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
  createMaterial(classId: string, draft: MaterialDraft): Promise<ClassroomResult<{ material: ClientClassMaterial }>>;
  updateMaterial(id: string, patch: Partial<MaterialDraft>): Promise<ClassroomResult<{ material: ClientClassMaterial }>>;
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
    async updateMaterial(materialId, patch) {
      await wait();
      if (scenario === "instructorSaveFailure") return saveFailed;
      const m = materials.find((x) => x.id === materialId);
      if (!m) return { ok: false, kind: "notFound", message: "That material couldn't be found." };
      if (patch.title !== undefined) m.title = patch.title.trim();
      if (patch.content !== undefined) m.content = patch.content.trim();
      m.updatedAt = new Date().toISOString();
      return ok({ material: { ...m } });
    },
  };
}