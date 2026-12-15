"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ScreenLinks from "@/components/ScreenLinks";
import DeleteTopicDialog from "@/components/topics/DeleteTopicDialog";
import type { ClientSubject, ClientTopic, MaterialsClient, TopicDeletionPreview } from "@/lib/materials-client";

// The subjects/topics screen (EXQ-107). Lists subjects and their topics and
// wires create / rename / delete through the MaterialsClient. Successful
// mutations update local state; a page reload re-reads from the server.
type Props = { client: MaterialsClient };
type Status = "loading" | "error" | "ready";

export default function SubjectsManager({ client }: Props) {
  const [status, setStatus] = useState<Status>("loading");
  const [subjects, setSubjects] = useState<ClientSubject[]>([]);
  const [topicsBySubject, setTopicsBySubject] = useState<Record<string, ClientTopic[]>>({});
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [newSubjectName, setNewSubjectName] = useState("");
  const [editSubjectId, setEditSubjectId] = useState<string | null>(null);
  const [editSubjectDraft, setEditSubjectDraft] = useState("");
  const [confirmDeleteSubjectId, setConfirmDeleteSubjectId] = useState<string | null>(null);

  const [newTopicSubjectId, setNewTopicSubjectId] = useState<string | null>(null);
  const [newTopicDraft, setNewTopicDraft] = useState("");
  const [editTopicId, setEditTopicId] = useState<string | null>(null);
  const [editTopicDraft, setEditTopicDraft] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<{ topic: ClientTopic; preview: TopicDeletionPreview } | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setStatus("loading");
      setLoadError("");
      const subs = await client.listSubjects();
      if (!active) return;
      if (!subs.ok) {
        setLoadError(subs.message);
        setStatus("error");
        return;
      }
      const map: Record<string, ClientTopic[]> = {};
      for (const s of subs.subjects) {
        const t = await client.listTopics(s.id);
        if (!active) return;
        map[s.id] = t.ok ? t.topics : [];
      }
      setSubjects(subs.subjects);
      setTopicsBySubject(map);
      setStatus("ready");
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  async function createSubject() {
    const name = newSubjectName.trim();
    if (!name || busy) return;
    setBusy(true);
    setActionError(null);
    const r = await client.createSubject(name);
    setBusy(false);
    if (r.ok) {
      setSubjects((prev) => [...prev, r.subject]);
      setTopicsBySubject((prev) => ({ ...prev, [r.subject.id]: [] }));
      setNewSubjectName("");
    } else setActionError(r.message);
  }

  async function saveSubjectRename(id: string) {
    const name = editSubjectDraft.trim();
    if (!name || busy) return;
    setBusy(true);
    setActionError(null);
    const r = await client.updateSubject(id, name);
    setBusy(false);
    if (r.ok) {
      setSubjects((prev) => prev.map((s) => (s.id === id ? r.subject : s)));
      setEditSubjectId(null);
    } else setActionError(r.message);
  }

  async function deleteSubject(id: string) {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    const r = await client.deleteSubject(id);
    setBusy(false);
    if (r.ok) {
      setSubjects((prev) => prev.filter((s) => s.id !== id));
      setTopicsBySubject((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setConfirmDeleteSubjectId(null);
    } else setActionError(r.message);
  }

  async function createTopic(subjectId: string) {
    const title = newTopicDraft.trim();
    if (!title || busy) return;
    setBusy(true);
    setActionError(null);
    const r = await client.createTopic(subjectId, title);
    setBusy(false);
    if (r.ok) {
      setTopicsBySubject((prev) => ({ ...prev, [subjectId]: [...(prev[subjectId] ?? []), r.topic] }));
      setNewTopicDraft("");
      setNewTopicSubjectId(null);
    } else setActionError(r.message);
  }

  async function saveTopicRename(topic: ClientTopic) {
    const title = editTopicDraft.trim();
    if (!title || busy) return;
    setBusy(true);
    setActionError(null);
    const r = await client.updateTopic(topic.id, { title });
    setBusy(false);
    if (r.ok) {
      setTopicsBySubject((prev) => ({
        ...prev,
        [topic.subjectId]: (prev[topic.subjectId] ?? []).map((t) => (t.id === topic.id ? r.topic : t)),
      }));
      setEditTopicId(null);
    } else setActionError(r.message);
  }

  async function openDeleteTopic(topic: ClientTopic) {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    const r = await client.previewTopicDeletion(topic.id);
    setBusy(false);
    if (r.ok) {
      setDeleteTarget({ topic, preview: r.preview });
      setDialogError(null);
    } else setActionError(r.message);
  }

  async function confirmDeleteTopic(expectedTitle: string) {
    if (!deleteTarget || dialogBusy) return;
    const topic = deleteTarget.topic;
    setDialogBusy(true);
    setDialogError(null);
    const r = await client.confirmTopicDeletion(topic.id, expectedTitle);
    setDialogBusy(false);
    if (r.ok) {
      setTopicsBySubject((prev) => ({
        ...prev,
        [topic.subjectId]: (prev[topic.subjectId] ?? []).filter((t) => t.id !== topic.id),
      }));
      setDeleteTarget(null);
    } else setDialogError(r.message);
  }

  return (
    <div className="container topics-page">
      <ScreenLinks />
      <div className="topics-header">
        <h1>My Subjects</h1>
      </div>

      <form className="inline-form" onSubmit={(e) => { e.preventDefault(); createSubject(); }}>
        <input
          aria-label="New subject name"
          placeholder="New subject name"
          value={newSubjectName}
          disabled={busy}
          onChange={(e) => setNewSubjectName(e.target.value)}
        />
        <button type="submit" className="btn-primary" disabled={busy || newSubjectName.trim() === ""}>
          Add subject
        </button>
      </form>

      {actionError && <div role="alert" className="explain-alert">{actionError}</div>}

      {status === "loading" && <p className="muted">Loading your subjects...</p>}

      {status === "error" && (
        <div>
          <p className="error-message">{loadError}</p>
          <button type="button" className="btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
            Retry
          </button>
        </div>
      )}

      {status === "ready" && subjects.length === 0 && (
        <p className="history-empty">You don&apos;t have any subjects yet. Create your first subject above to get started.</p>
      )}

      {status === "ready" &&
        subjects.map((subject) => {
          const topics = topicsBySubject[subject.id] ?? [];
          return (
            <section key={subject.id} className="topics-subject">
              <div className="subject-head">
                {editSubjectId === subject.id ? (
                  <form className="inline-form" onSubmit={(e) => { e.preventDefault(); saveSubjectRename(subject.id); }}>
                    <input
                      aria-label={`Rename subject ${subject.name}`}
                      value={editSubjectDraft}
                      disabled={busy}
                      onChange={(e) => setEditSubjectDraft(e.target.value)}
                    />
                    <button type="submit" className="btn-primary" disabled={busy || editSubjectDraft.trim() === ""}>Save</button>
                    <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEditSubjectId(null)}>Cancel</button>
                  </form>
                ) : (
                  <>
                    <h2>{subject.name}</h2>
                    <div className="subject-actions">
                      <button type="button" className="btn-secondary" aria-label={`Rename subject ${subject.name}`} disabled={busy} onClick={() => { setEditSubjectId(subject.id); setEditSubjectDraft(subject.name); }}>Rename</button>
                      <button type="button" className="btn-secondary" aria-label={`Delete subject ${subject.name}`} disabled={busy} onClick={() => setConfirmDeleteSubjectId(subject.id)}>Delete</button>
                      <button type="button" className="btn-primary" aria-label={`Add a topic to ${subject.name}`} disabled={busy} onClick={() => { setNewTopicSubjectId(subject.id); setNewTopicDraft(""); }}>New topic</button>
                    </div>
                  </>
                )}
              </div>

              {confirmDeleteSubjectId === subject.id && (
                <div role="alert" className="explain-alert">
                  Delete &quot;{subject.name}&quot; and its {topics.length} topic{topics.length === 1 ? "" : "s"}? This can&apos;t be undone.
                  <div className="modal-actions">
                    <button type="button" className="btn-secondary" disabled={busy} onClick={() => setConfirmDeleteSubjectId(null)}>Cancel</button>
                    <button type="button" className="btn-primary" disabled={busy} onClick={() => deleteSubject(subject.id)}>Delete subject</button>
                  </div>
                </div>
              )}

              {newTopicSubjectId === subject.id && (
                <form className="inline-form" onSubmit={(e) => { e.preventDefault(); createTopic(subject.id); }}>
                  <input
                    aria-label={`New topic in ${subject.name}`}
                    placeholder="New topic title"
                    value={newTopicDraft}
                    disabled={busy}
                    onChange={(e) => setNewTopicDraft(e.target.value)}
                  />
                  <button type="submit" className="btn-primary" disabled={busy || newTopicDraft.trim() === ""}>Add topic</button>
                  <button type="button" className="btn-secondary" disabled={busy} onClick={() => setNewTopicSubjectId(null)}>Cancel</button>
                </form>
              )}

              {topics.length === 0 ? (
                <p className="muted">No topics yet. Use New topic to add your first one.</p>
              ) : (
                <div className="topics-grid">
                  {topics.map((topic) => (
                    <div key={topic.id} className="topic-card">
                      {editTopicId === topic.id ? (
                        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); saveTopicRename(topic); }}>
                          <input
                            aria-label={`Rename topic ${topic.title}`}
                            value={editTopicDraft}
                            disabled={busy}
                            onChange={(e) => setEditTopicDraft(e.target.value)}
                          />
                          <button type="submit" className="btn-primary" disabled={busy || editTopicDraft.trim() === ""}>Save</button>
                          <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEditTopicId(null)}>Cancel</button>
                        </form>
                      ) : (
                        <>
                          <div className="topic-card-head"><h3>{topic.title}</h3></div>
                          <nav aria-label="Study links" className="topic-card-links">
                            <Link href={`/notes?topic=${encodeURIComponent(topic.id)}`}>Notes</Link>{" · "}
                            <Link href={`/explain?topic=${encodeURIComponent(topic.id)}`}>Explain</Link>{" · "}
                            <Link href={`/history?topic=${encodeURIComponent(topic.id)}`}>History</Link>
                          </nav>
                          <div className="topic-card-actions">
                            <button type="button" className="btn-secondary" aria-label={`Rename topic ${topic.title}`} disabled={busy} onClick={() => { setEditTopicId(topic.id); setEditTopicDraft(topic.title); }}>Rename</button>
                            <button type="button" className="btn-secondary" aria-label={`Delete topic ${topic.title}`} disabled={busy} onClick={() => openDeleteTopic(topic)}>Delete</button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}

      {deleteTarget && (
        <DeleteTopicDialog
          preview={deleteTarget.preview}
          busy={dialogBusy}
          error={dialogError}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDeleteTopic}
        />
      )}
    </div>
  );
}