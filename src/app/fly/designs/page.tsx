// src/app/fly/designs/page.tsx - the cyborg design review: look at every part, approve or reject it (nothing unapproved ever shows in the game).
import type { Metadata } from 'next';
import DesignReview from '@/components/fly/DesignReview';

export const metadata: Metadata = { title: '2185 designs', robots: { index: false, follow: false } };

export default function DesignsPage() {
  return <DesignReview />;
}
