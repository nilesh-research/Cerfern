import { TablePageSkeleton } from '@/components/admin/skeletons';

export default function Loading() {
  return <TablePageSkeleton label="Loading audit log" cols={5} />;
}
