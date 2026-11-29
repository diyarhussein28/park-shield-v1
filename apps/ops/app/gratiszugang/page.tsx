import { requireStaff } from '@/lib/page';
import { opsServer } from '@/lib/server';
import { GrantsView, type GrantList } from './grants';

export const dynamic = 'force-dynamic';

export default async function ComplimentaryPage() {
  const me = await requireStaff();
  const grants = await opsServer<GrantList>('/ops/v1/complimentary');
  return <GrantsView me={me} initial={grants.data} />;
}
