"use client";

import { useState } from "react";
import { useToast } from "@/components/toast/ToastProvider";

type Props = {
  open: boolean;
  onClose: () => void;
};

export default function NewTopicModal({ open, onClose }: Props) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [touched, setTouched] = useState(false);
  const { toast } = useToast();

  if (!open) return null;

  // Completion criterion 2: both name and description are validated.
  const nameError = name.trim() === "" ? "Name is required" : "";
  const descriptionError = description.trim() === "" ? "Description is required" : "";
  const isValid = nameError === "" && descriptionError === "";

  function handleCreate() {
    setTouched(true);
    if (!isValid) return;
    // No backend yet (EXQ-86), so this just confirms the create in the UI.
    toast({ message: `Topic "${name.trim()}" created`, variant: "success" });
    setName("");
    setDescription("");
    setTouched(false);
    onClose();
  }

  return (
    <div className="modal-overlay">
      <div role="dialog" aria-modal="true" aria-label="New topic" className="modal">
        <h2>New topic</h2>

        <label className="modal-label">
          Name
          <input className="modal-input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {touched && nameError && <p className="error-message">{nameError}</p>}

        <label className="modal-label">
          Description
          <textarea
            className="modal-input modal-textarea"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        {touched && descriptionError && <p className="error-message">{descriptionError}</p>}

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={handleCreate}>
            Create
          </button>
        </div>
      </div>
    </div>
  );
}