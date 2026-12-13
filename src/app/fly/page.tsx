// src/app/fly/page.tsx
import type { Metadata } from 'next';
import FlyApp from '@/components/fly/FlyApp';

export const metadata: Metadata = {
  title: '2185',
  description: '2185: fly from your Vault to the Moon, Mars and Pluto without a loading screen.',
  robots: { index: false, follow: false }, // not public until /fly is released
  alternates: { canonical: '/fly' },
};

export default function FlyPage() {
  return <FlyApp />;
}
