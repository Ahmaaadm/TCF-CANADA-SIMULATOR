import type { Metadata } from 'next';
import { SeriesGrid } from '@/components/SeriesGrid';
import { getSeriesIndex } from '@/lib/data';

export const metadata: Metadata = { title: 'Séries' };

export default async function SeriesPage() {
  const series = await getSeriesIndex();
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <header className="mb-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">TCF Canada</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Compréhension écrite</h1>
        <p className="mt-2 text-slate-600">
          {series.length} séries d’entraînement · 39 questions · 60 min · correction immédiate
        </p>
      </header>
      <SeriesGrid series={series} />
    </main>
  );
}
