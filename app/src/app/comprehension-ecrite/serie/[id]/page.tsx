import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ExamApp } from '@/components/exam/ExamApp';
import { getSeries, getSeriesIndex } from '@/lib/data';

type Props = PageProps<'/comprehension-ecrite/serie/[id]'>;

export async function generateStaticParams() {
  return (await getSeriesIndex()).map((s) => ({ id: s.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const s = await getSeries(id);
  return { title: s?.title ?? 'Série introuvable' };
}

async function SeriesLoader({ params }: { params: Props['params'] }) {
  const { id } = await params;
  const series = await getSeries(id);
  if (!series) notFound();
  return <ExamApp series={series} />;
}

export default function SeriePage({ params }: Props) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-slate-600">Chargement…</p>}>
      <SeriesLoader params={params} />
    </Suspense>
  );
}
