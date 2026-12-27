import { notFound } from 'next/navigation';
import Home from '../page';

const routes: Record<string, Parameters<typeof Home>[0]['initialTab']> = {
  bounties: 'market',
  'my-bounties': 'mine',
  claims: 'claims',
  'admin/claims': 'verify',
  'admin/bounties': 'admin-bounties',
  profile: 'profile',
  withdrawals: 'withdraw',
};

export default async function WorkspaceRoute({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const tab = routes[slug.join('/')];
  if (!tab) notFound();
  return <Home initialTab={tab} />;
}
