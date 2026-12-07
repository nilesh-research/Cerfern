import { TablePageSkeleton } from '@/components/admin/skeletons';

export default function Loading() {
  return <TablePageSkeleton label="Loading applications" cols={5} tabs />;
}
