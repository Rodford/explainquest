"use client";

import { useCallback, useEffect, useState } from "react";
import {
  type ClassroomClient,
  type ClientClass,
  type ClientClassMaterial,
} from "@/lib/classroom-client";

type ClassesState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; classes: ClientClass[] };

type MaterialsState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "loaded"; materials: ClientClassMaterial[] };

export default function StudentClassReader({ client }: { client: ClassroomClient }) {
  const [classesState, setClassesState] = useState<ClassesState>({ status: "loading" });
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [materialsState, setMaterialsState] = useState<MaterialsState>({ status: "loading" });
  const [selectedMaterialId, setSelectedMaterialId] = useState<string | null>(null);

  const loadClasses = useCallback(async () => {
    setClassesState({ status: "loading" });
    const res = await client.listClasses();
    if (!res.ok) {
      setClassesState({ status: "error", message: res.message });
      return;
    }
    setClassesState({ status: "loaded", classes: res.classes });
  }, [client]);

  const loadMaterials = useCallback(
    async (classId: string) => {
      setMaterialsState({ status: "loading" });
      setSelectedMaterialId(null);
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

  function renderClasses() {
    if (classesState.status === "loading") {
      return <p className="classroom-muted">Loading your classes...</p>;
    }
    if (classesState.status === "error") {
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
      return <p className="classroom-muted">You aren&apos;t enrolled in any classes yet.</p>;
    }
    return (
      <ul className="classroom-class-list">
        {classesState.classes.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={`classroom-class${c.id === selectedClassId ? " selected" : ""}`}
              aria-pressed={c.id === selectedClassId}
              onClick={() => setSelectedClassId(c.id)}
            >
              <span className="classroom-class-name">{c.name}</span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  function renderMaterials() {
    if (!selectedClassId) {
      return <p className="classroom-muted">Select a class to read its material.</p>;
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
    if (materialsState.materials.length === 0) {
      return <p className="classroom-muted">No material has been posted to this class yet.</p>;
    }

    const selected = materialsState.materials.find((m) => m.id === selectedMaterialId) ?? null;

    return (
      <div className="classroom-reader">
        <ul className="classroom-material-list">
          {materialsState.materials.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className={`classroom-class${m.id === selectedMaterialId ? " selected" : ""}`}
                aria-pressed={m.id === selectedMaterialId}
                onClick={() => setSelectedMaterialId(m.id)}
              >
                <span className="classroom-class-name">{m.title}</span>
              </button>
            </li>
          ))}
        </ul>

        {selected ? (
          <article className="classroom-reader-article">
            <h3>{selected.title}</h3>
            <p className="classroom-reader-body">{selected.content}</p>
            <p className="classroom-muted">Updated {new Date(selected.updatedAt).toLocaleDateString()}</p>
          </article>
        ) : (
          <p className="classroom-muted">Pick a material to start reading.</p>
        )}
      </div>
    );
  }

  return (
    <main className="container classroom-workspace">
      <h1>My classes</h1>
      <p className="intro">Open a class you&apos;re enrolled in and read the material your instructor posted.</p>

      <section className="panel">
        <h2 className="classroom-section-heading">Enrolled classes</h2>
        {renderClasses()}
      </section>

      <section className="panel">
        <h2 className="classroom-section-heading">Material</h2>
        {renderMaterials()}
      </section>
    </main>
  );
}