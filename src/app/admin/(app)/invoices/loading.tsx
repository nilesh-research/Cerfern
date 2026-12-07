import { TablePageSkeleton } from '@/components/admin/skeletons';

export default function Loading() {
  return <TablePageSkeleton label="Loading invoices and quotations" cols={6} tabs />;
}
