import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-2xl font-bold">Page introuvable</h1>
      <p className="mt-2 text-slate-600">Cette série n’existe pas.</p>
      <Link href="/comprehension-ecrite/series" className="mt-6 inline-block rounded-xl bg-blue-700 px-5 py-2.5 font-semibold text-white hover:bg-blue-800">
        Voir toutes les séries
      </Link>
    </main>
  );
}
