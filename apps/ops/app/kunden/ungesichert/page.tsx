import { notFound } from 'next/navigation';
import { requireStaff } from '@/lib/page';
import { opsServer } from '@/lib/server';
import { Unsecured, type UnsecuredList } from './unsecured';

export const dynamic = 'force-dynamic';

export default async function UnsecuredPage() {
  const me = await requireStaff();
  if (!me.permissions.includes('customer.read_masked')) notFound();
  const res = await opsServer<UnsecuredList>('/ops/v1/customers/unsecured');
  return <Unsecured me={me} data={res.data} />;
}
