"use client";

// In the App Router, Next automatically renders this when a route segment
// throws while rendering, instead of white-screening. It has to be a client
// component. The reset() prop re-renders the segment, so "Try again" recovers
// without a full page reload (EXQ-33 completion criterion 1).
export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg p-8 text-center">
      <h1 className="text-2xl font-bold text-[#252B45]">Something went wrong</h1>
      <p className="mt-2 text-gray-600">
        An unexpected error happened while loading this page.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-lg bg-[#7040E8] px-4 py-2 font-medium text-white"
      >
        Try again
      </button>
    </div>
  );
}