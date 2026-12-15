// Client-side wiring for subjects/topics (EXQ-107). Calls the EXQ-106 routes and
// normalizes every response into one MaterialsResult. The screen talks to a
// MaterialsClient (real or mock) so it can be built and tested without a backend.

export type ClientSubject = { id: string; name: string };
export type ClientTopic = { id: string; subjectId: string; title: string };

// Shape returned by GET /api/topics/[id] (the deletion preview RPC).
export type TopicDeletionPreview = {
  title: string;
  notes: number;
  attempts: number;
  evaluations: number;
  openQuests: number;
  completedQuests: number;
  retainedXp: number;
};

export type MaterialsErrorKind =
  | "validation"
  | "unauthorized"
  | "forbidden"
  | "notFound"
  | "conflict"
  | "unavailable"
  | "network"
  | "unknown";

export type MaterialsError = { ok: false; kind: MaterialsErrorKind; message: string };
export type MaterialsResult<T> = ({ ok: true } & T) | MaterialsError;

function mapError(status: number, serverMessage: unknown): MaterialsError {
  const msg = typeof serverMessage === "string" ? serverMessage : null;
  const kind: MaterialsErrorKind =
    status === 400 ? "validation" :
    status === 401 ? "unauthorized" :
    status === 403 ? "forbidden" :
    status === 404 ? "notFound" :
    status === 409 ? "conflict" :
    status === 503 ? "unavailable" : "unknown";
  const fallback: Record<MaterialsErrorKind, string> = {
    validation: "Check the required fields and try again.",
    unauthorized: "Sign in to manage your subjects and topics.",
    forbidden: "You can only manage your own subjects and topics.",
    notFound: "That subject or topic couldn't be found.",
    conflict: "This changed since you loaded it. Reload and try again.",
    unavailable: "Subject and topic storage is temporarily unavailable.",
    network: "Couldn't reach the server. Check your connection and try again.",
    unknown: "Something went wrong. Try again.",
  };
  return { ok: false, kind, message: msg ?? fallback[kind] };
}

const mapSubject = (r: any): ClientSubject => ({ id: String(r?.id ?? ""), name: String(r?.name ?? "") });
const mapTopic = (r: any): ClientTopic => ({ id: String(r?.id ?? ""), subjectId: String(r?.subject_id ?? ""), title: String(r?.title ?? "") });

async function request<T>(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  token: string | undefined,
  map: (data: any) => T
): Promise<MaterialsResult<T>> {
  let response: Response;
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  try {
    response = await fetchImpl(url, { ...init, headers });
  } catch {
    return { ok: false, kind: "network", message: "Couldn't reach the server. Check your connection and try again." };
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) return mapError(response.status, (data as { error?: unknown } | null)?.error);
  return { ok: true, ...map(data) } as MaterialsResult<T>;
}

// ---- Raw functions (fetchImpl + token injectable) ---------------------------

export const listSubjects = (fetchImpl: typeof fetch = fetch, token?: string) =>
  request("/api/subjects", { method: "GET" }, fetchImpl, token, (d) => ({ subjects: Array.isArray(d) ? d.map(mapSubject) : [] }));

export const createSubject = (name: string, fetchImpl: typeof fetch = fetch, token?: string) =>
  request("/api/subjects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) }, fetchImpl, token, (d) => ({ subject: mapSubject(d) }));

export const updateSubject = (id: string, name: string, fetchImpl: typeof fetch = fetch, token?: string) =>
  request(`/api/subjects/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) }, fetchImpl, token, (d) => ({ subject: mapSubject(d) }));

export const deleteSubject = (id: string, fetchImpl: typeof fetch = fetch, token?: string) =>
  request(`/api/subjects/${encodeURIComponent(id)}`, { method: "DELETE" }, fetchImpl, token, (d) => ({ id: String(d?.id ?? id) }));

export const listTopics = (subjectId: string, fetchImpl: typeof fetch = fetch, token?: string) =>
  request(`/api/topics?subjectId=${encodeURIComponent(subjectId)}`, { method: "GET" }, fetchImpl, token, (d) => ({ topics: Array.isArray(d) ? d.map(mapTopic) : [] }));

export const createTopic = (subjectId: string, title: string, fetchImpl: typeof fetch = fetch, token?: string) =>
  request("/api/topics", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subjectId, title }) }, fetchImpl, token, (d) => ({ topic: mapTopic(d) }));

export const updateTopic = (id: string, patch: { title?: string; subjectId?: string }, fetchImpl: typeof fetch = fetch, token?: string) =>
  request(`/api/topics/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }, fetchImpl, token, (d) => ({ topic: mapTopic(d) }));

export const previewTopicDeletion = (id: string, fetchImpl: typeof fetch = fetch, token?: string) =>
  request(`/api/topics/${encodeURIComponent(id)}`, { method: "GET" }, fetchImpl, token, (d) => ({ preview: d as TopicDeletionPreview }));

export const confirmTopicDeletion = (id: string, expectedTitle: string, fetchImpl: typeof fetch = fetch, token?: string) =>
  request(`/api/topics/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: true, expectedTitle }) }, fetchImpl, token, (d) => ({ result: d }));

// ---- Client interface (what the screen depends on) --------------------------

export type MaterialsClient = {
  listSubjects: () => Promise<MaterialsResult<{ subjects: ClientSubject[] }>>;
  createSubject: (name: string) => Promise<MaterialsResult<{ subject: ClientSubject }>>;
  updateSubject: (id: string, name: string) => Promise<MaterialsResult<{ subject: ClientSubject }>>;
  deleteSubject: (id: string) => Promise<MaterialsResult<{ id: string }>>;
  listTopics: (subjectId: string) => Promise<MaterialsResult<{ topics: ClientTopic[] }>>;
  createTopic: (subjectId: string, title: string) => Promise<MaterialsResult<{ topic: ClientTopic }>>;
  updateTopic: (id: string, patch: { title?: string; subjectId?: string }) => Promise<MaterialsResult<{ topic: ClientTopic }>>;
  previewTopicDeletion: (id: string) => Promise<MaterialsResult<{ preview: TopicDeletionPreview }>>;
  confirmTopicDeletion: (id: string, expectedTitle: string) => Promise<MaterialsResult<{ result: unknown }>>;
};

// Binds the raw functions to real fetch + the current access token.
export function realMaterialsClient(getAccessToken?: () => string | undefined): MaterialsClient {
  const t = () => getAccessToken?.();
  return {
    listSubjects: () => listSubjects(fetch, t()),
    createSubject: (name) => createSubject(name, fetch, t()),
    updateSubject: (id, name) => updateSubject(id, name, fetch, t()),
    deleteSubject: (id) => deleteSubject(id, fetch, t()),
    listTopics: (subjectId) => listTopics(subjectId, fetch, t()),
    createTopic: (subjectId, title) => createTopic(subjectId, title, fetch, t()),
    updateTopic: (id, patch) => updateTopic(id, patch, fetch, t()),
    previewTopicDeletion: (id) => previewTopicDeletion(id, fetch, t()),
    confirmTopicDeletion: (id, expectedTitle) => confirmTopicDeletion(id, expectedTitle, fetch, t()),
  };
}

// ---- In-memory mock client (for the demo page and UI tests) -----------------

export type MaterialsScenario = "populated" | "empty" | "loadFailure";

export function makeMockMaterials(scenario: MaterialsScenario = "populated", delayMs = 300): MaterialsClient {
  let nextId = 100;
  const id = () => `m${nextId++}`;
  const subjects: ClientSubject[] =
    scenario === "populated"
      ? [
          { id: "s1", name: "Introduction to Programming" },
          { id: "s2", name: "Data Structures" },
        ]
      : [];
  const topics: ClientTopic[] =
    scenario === "populated"
      ? [
          { id: "t1", subjectId: "s1", title: "Loops" },
          { id: "t2", subjectId: "s1", title: "Functions" },
          { id: "t4", subjectId: "s2", title: "Arrays" },
        ]
      : [];

  const wait = () => new Promise((r) => setTimeout(r, delayMs));
  const ok = <T>(value: T) => ({ ok: true, ...value } as { ok: true } & T);

  return {
    async listSubjects() {
      await wait();
      if (scenario === "loadFailure") return { ok: false, kind: "unknown", message: "Couldn't load your subjects. Try again." };
      return ok({ subjects: [...subjects] });
    },
    async createSubject(name) {
      await wait();
      const subject = { id: id(), name: name.trim() };
      subjects.push(subject);
      return ok({ subject });
    },
    async updateSubject(sid, name) {
      await wait();
      const s = subjects.find((x) => x.id === sid);
      if (!s) return { ok: false, kind: "notFound", message: "That subject couldn't be found." };
      s.name = name.trim();
      return ok({ subject: { ...s } });
    },
    async deleteSubject(sid) {
      await wait();
      const i = subjects.findIndex((x) => x.id === sid);
      if (i >= 0) subjects.splice(i, 1);
      for (let j = topics.length - 1; j >= 0; j--) if (topics[j].subjectId === sid) topics.splice(j, 1);
      return ok({ id: sid });
    },
    async listTopics(subjectId) {
      await wait();
      return ok({ topics: topics.filter((t) => t.subjectId === subjectId) });
    },
    async createTopic(subjectId, title) {
      await wait();
      const topic = { id: id(), subjectId, title: title.trim() };
      topics.push(topic);
      return ok({ topic });
    },
    async updateTopic(tid, patch) {
      await wait();
      const t = topics.find((x) => x.id === tid);
      if (!t) return { ok: false, kind: "notFound", message: "That topic couldn't be found." };
      if (patch.title !== undefined) t.title = patch.title.trim();
      if (patch.subjectId !== undefined) t.subjectId = patch.subjectId;
      return ok({ topic: { ...t } });
    },
    async previewTopicDeletion(tid) {
      await wait();
      const t = topics.find((x) => x.id === tid);
      if (!t) return { ok: false, kind: "notFound", message: "That topic couldn't be found." };
      return ok({
        preview: { title: t.title, notes: 1, attempts: 2, evaluations: 2, openQuests: 1, completedQuests: 1, retainedXp: 50 },
      });
    },
    async confirmTopicDeletion(tid) {
      await wait();
      const i = topics.findIndex((x) => x.id === tid);
      if (i >= 0) topics.splice(i, 1);
      return ok({ result: { id: tid, deleted: true } });
    },
  };
}