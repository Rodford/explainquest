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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="New topic"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
      >
        <h2 className="text-lg font-semibold text-[#252B45]">New topic</h2>

        <label className="mt-4 block text-sm font-medium text-[#252B45]">
          Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-gray-300 p-2 focus:border-[#7040E8] focus:outline-none focus:ring-2 focus:ring-[#7040E8]/30"
          />
        </label>
        {touched && nameError && <p className="mt-1 text-sm text-red-600">{nameError}</p>}

        <label className="mt-4 block text-sm font-medium text-[#252B45]">
          Description
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="mt-1 h-24 w-full resize-none rounded-lg border border-gray-300 p-2 focus:border-[#7040E8] focus:outline-none focus:ring-2 focus:ring-[#7040E8]/30"
          />
        </label>
        {touched && descriptionError && (
          <p className="mt-1 text-sm text-red-600">{descriptionError}</p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 font-medium text-gray-600 hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCreate}
            className="rounded-lg bg-[#7040E8] px-4 py-2 font-medium text-white"
          >
            Create
          </button>
        </div>
      </div>
    </div>
  );
}