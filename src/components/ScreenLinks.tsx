import Link from 'next/link';

export default function ScreenLinks({ topicId }: { topicId?: string }) {
  const query = topicId ? `?topic=${encodeURIComponent(topicId)}` : '';
  return <nav aria-label="Study screens">
    <Link href="/">Home</Link>{' · '}
    <Link href="/topics">Topics</Link>{' · '}
    <Link href={`/notes${query}`}>Notes</Link>{' · '}
    <Link href="/import">Import</Link>{' · '}
    <Link href={`/explain${query}`}>Explain</Link>{' · '}
    <Link href={`/history${query}`}>History</Link>{' · '}
    <Link href="/review">Review</Link>{' · '}
    <Link href="/classes">Classes</Link>{' · '}
    <Link href="/account">Account</Link>
  </nav>;
}