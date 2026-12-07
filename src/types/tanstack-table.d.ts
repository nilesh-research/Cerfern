import type { RowData } from '@tanstack/react-table';

declare module '@tanstack/react-table' {
  /** Per-column presentation hints used by the admin DataTable. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- type parameters must match the library's declaration to merge
  interface ColumnMeta<TData extends RowData, TValue> {
    className?: string;
  }
}
