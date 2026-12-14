import type { Metadata } from 'next';

// Home = the series list (static export: no server-side redirect).
export { default } from './comprehension-ecrite/series/page';
export const metadata: Metadata = { title: { absolute: 'Compréhension écrite · TCF Canada' } };
