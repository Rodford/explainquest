import Link from "next/link";

// Next renders this for any route that doesn't match (a 404).
export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg p-8 text-center">
      <h1 className="text-3xl font-bold text-[#7040E8]">404</h1>
      <p className="mt-2 text-lg font-medium text-[#252B45]">Page not found</p>
      <p className="mt-1 text-gray-600">
        We couldn&apos;t find the page you were looking for.
      </p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-lg bg-[#7040E8] px-4 py-2 font-medium text-white"
      >
        Back home
      </Link>
    </div>
  );
}