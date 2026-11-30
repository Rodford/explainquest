"use client";

import { useState } from "react";

// Demo page for the error boundary (EXQ-33). It does not throw on load, so the
// production build stays green. Clicking the button flips a state flag, which
// makes it throw during render and hands off to app/error.tsx and its
// "Try again" recovery.
export default function CrashTest() {
  const [boom, setBoom] = useState(false);

  if (boom) {
    throw new Error("Intentional crash to demo the error boundary");
  }

  return (
    <div className="mx-auto max-w-lg p-8 text-center">
      <h1 className="text-2xl font-bold text-[#252B45]">Error boundary demo</h1>
      <p className="mt-2 text-gray-600">
        Click below to throw a render error and see the boundary catch it.
      </p>
      <button
        type="button"
        onClick={() => setBoom(true)}
        className="mt-6 rounded-lg bg-[#7040E8] px-4 py-2 font-medium text-white"
      >
        Trigger test error
      </button>
    </div>
  );
}