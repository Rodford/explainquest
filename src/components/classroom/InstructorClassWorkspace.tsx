"use client";

import { useCallback, useEffect, useState } from "react";
import {
  type ClassroomClient,
  type ClientClass,
  type ClientClassMaterial,
  type MaterialDraft,
} from "@/lib/classroom-client";

type ClassesState =
  | { status: "loading" }
  | { status: "error"; kind: string; message: string }
  | { status: "loaded"; classes: ClientClass[] };

type MaterialsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; materials: ClientClassMaterial[] };

type Editor =
  | { mode: "create" }
  | { mode: "edit"; material: ClientClassMaterial };

type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };

function MaterialForm({
  initial,
  busy,
  onSave,
  onCancel,
}: {
  initial: MaterialDraft;
  busy: boolean;
  onSave: (draft: MaterialDraft) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState(initial.content);
  const canSave = title.trim().length > 0 && !busy;

  return (
    <div className="panel classroom-editor">
      <label htmlFor="material-title">Title</label>
      <input
        id="material-title"
        value={title}
        disabled={busy}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Material title"
      />
      <label htmlFor="material-content">Material</label>
      <textarea
        id="material-content"
        value={content}
        disabled={busy}
        rows={6}
        onChange={(e) => setContent(e.target.value)}
        placeholder="What should students read?"
      />
      <div className="classroom-actions">
        <button type="button" className="explain-submit" disabled={!canSave} onClick={() => onSave({ title, content })}>
          {busy ? "Saving..." : "Save material"}
        </button>
        <button type="button" className="classroom-secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

// canManage gates the editing controls. Default true (instructor editor + demo);
// a non-instructor surface can pass false to render the material read-only.
export default function InstructorClassWorkspace({
  client,
  canManage = true,
}: {
  client: ClassroomClient;
  canManage?: boolean;
}) {
  const [classesState, setClassesState] = useState<ClassesState>({ status: "loading" });
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [materialsState, setMaterialsState] = useState<MaterialsState>({ status: "loading" });
  const [editor, setEditor] = useState<Editor | null>(null);
  const [save, setSave] = useState<SaveState>({ status: "idle" });

  const loadClasses = useCallback(async () => {
    setClassesState({ status: "loading" });
    const res = await client.listClasses();
    if (!res.ok) {
      setClassesState({ status: "error", kind: res.kind, message: res.message });
      return;
    }
    setClassesState({ status: "loaded", classes: res.classes });
  }, [client]);

  const loadMaterials = useCallback(
    async (classId: string) => {
      setMaterialsState({ status: "loading" });
      const res = await client.listMaterials(classId);
      if (!res.ok) {
        setMaterialsState({ status: "error", message: res.message });
        return;
      }
      setMaterialsState({ status: "loaded", materials: res.materials });
    },
    [client],
  );

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    if (selectedClassId) loadMaterials(selectedClassId);
  }, [selectedClassId, loadMaterials]);

  function selectClass(classId: string) {
    setSelectedClassId(classId);
    setEditor(null);
    setSave({ status: "idle" });
  }

  function openCreate() {
    setEditor({ mode: "create" });
    setSave({ status: "idle" });
  }

  function openEdit(material: ClientClassMaterial) {
    setEditor({ mode: "edit", material });
    setSave({ status: "idle" });
  }

  async function saveMaterial(draft: MaterialDraft) {
    if (!selectedClassId || !editor) return;
    setSave({ status: "saving" });
    const res =
      editor.mode === "create"
        ? await client.createMaterial(selectedClassId, draft)
        : await client.updateMaterial(editor.material.classId, editor.material.id, draft);
    if (!res.ok) {
      setSave({ status: "error", message: res.message });
      return;
    }
    setSave({ status: "success", message: editor.mode === "create" ? "Material created." : "Changes saved." });
    setEditor(null);
    await loadMaterials(selectedClassId);
  }

  // ---- Class list (left rail of the journey) ----
  function renderClasses() {
    if (classesState.status === "loading") {
      return <p className="classroom-muted">Loading your classes...</p>;
    }
    if (classesState.status === "error") {
      if (classesState.kind === "accessDenied") {
        return (
          <div role="alert" className="explain-alert">
            {classesState.message} Ask Rodney to grant instructor access for your account.
          </div>
        );
      }
      return (
        <div>
          <div role="alert" className="explain-alert">
            {classesState.message}
          </div>
          <button type="button" className="classroom-secondary" onClick={loadClasses}>
            Retry
          </button>
        </div>
      );
    }
    if (classesState.classes.length === 0) {
      return <p className="classroom-muted">You don&apos;t have any provisioned classes yet.</p>;
    }
    return (
      <ul className="classroom-class-list">
        {classesState.classes.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={`classroom-class${c.id === selectedClassId ? " selected" : ""}`}
              aria-pressed={c.id === selectedClassId}
              onClick={() => selectClass(c.id)}
            >
              <span className="classroom-class-name">{c.name}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  // ---- Material panel for the selected class ----
  function renderMaterials() {
    if (!selectedClassId) {
      return <p className="classroom-muted">Select a class to see its material.</p>;
    }
    if (materialsState.status === "loading") {
      return <p className="classroom-muted">Loading material...</p>;
    }
    if (materialsState.status === "error") {
      return (
        <div>
          <div role="alert" className="explain-alert">
            {materialsState.message}
          </div>
          <button type="button" className="classroom-secondary" onClick={() => loadMaterials(selectedClassId)}>
            Retry
          </button>
        </div>
      );
    }

    return (
      <>
        {save.status === "success" && <p className="classroom-success" role="status">{save.message}</p>}

        {materialsState.materials.length === 0 ? (
          <p className="classroom-muted">No material in this class yet.</p>
        ) : (
          <ul className="classroom-material-list">
            {materialsState.materials.map((m) => (
              <li key={m.id} className="classroom-material">
                <div>
                  <p className="classroom-material-title">{m.title}</p>
                  <p className="classroom-muted">{m.content}</p>
                </div>
                {canManage && (
                  <button type="button" className="classroom-secondary" onClick={() => openEdit(m)}>
                    Edit
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {canManage &&
          (editor ? (
            <>
              {save.status === "error" && (
                <div role="alert" className="explain-alert">
                  {save.message}
                </div>
              )}
              <MaterialForm
                key={editor.mode === "edit" ? editor.material.id : "create"}
                initial={editor.mode === "edit" ? { title: editor.material.title, content: editor.material.content } : { title: "", content: "" }}
                busy={save.status === "saving"}
                onSave={saveMaterial}
                onCancel={() => setEditor(null)}
              />
            </>
          ) : (
            <button type="button" className="explain-submit classroom-new" onClick={openCreate}>
              New material
            </button>
          ))}
      </>
    );
  }

  return (
    <main className="container classroom-workspace">
      <h1>Instructor classes</h1>
      <p className="intro">Pick a provisioned class, review its material, and add or edit what students read.</p>

      <section className="panel">
        <h2 className="classroom-section-heading">Your classes</h2>
        {renderClasses()}
      </section>

      <section className="panel">
        <h2 className="classroom-section-heading">Class material</h2>
        {renderMaterials()}
      </section>
    </main>
  );
}