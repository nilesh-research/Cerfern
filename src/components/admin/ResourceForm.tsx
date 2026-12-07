'use client';

import { RESOURCES, type ResourceKey } from '@cerfern/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';
import { ApiError, api, get } from '@/lib/admin/api';
import { toFormValues, zodResolver, type AdminField, type FormValues } from '@/lib/admin/form';
import { qk, useIsAdmin } from '@/lib/admin/hooks';
import { Icon } from '@/lib/icons';
import { FieldsGrid } from './Fields';
import { Dialog, ErrorState, Skeleton, useConfirm, useToast } from './ui';

/** Create/edit dialog for any content resource, driven by the shared field config + zod schema. */
export function ResourceForm({
  rk,
  id,
  nextOrder,
  onClose,
}: {
  rk: ResourceKey;
  id: string | null;
  nextOrder: number;
  onClose: () => void;
}) {
  const def = RESOURCES[rk];
  const item = useQuery({
    queryKey: qk.item(`/admin/${rk}`, id ?? 'new'),
    queryFn: async ({ signal }) => (await get<FormValues>(`/admin/${rk}/${id ?? ''}`, signal)).data,
    enabled: Boolean(id),
    staleTime: 0,
  });
  const title = `${id ? 'Edit' : 'New'} ${def.single}`;
  if (id && item.isError) {
    return (
      <Dialog title={title} onClose={onClose}>
        <ErrorState
          message={item.error.message}
          onRetry={() => {
            void item.refetch();
          }}
        />
      </Dialog>
    );
  }
  if (id && !item.data) {
    return (
      <Dialog title={title} onClose={onClose}>
        <div aria-busy="true" role="status" aria-label="Loading">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} style={{ marginBottom: 14 }}>
              <Skeleton w={120} h={10} />
              <Skeleton h={32} style={{ marginTop: 6 }} />
            </div>
          ))}
        </div>
      </Dialog>
    );
  }
  return <ResourceFormInner rk={rk} id={id} item={item.data ?? null} nextOrder={nextOrder} onClose={onClose} title={title} />;
}

function ResourceFormInner({
  rk,
  id,
  item,
  nextOrder,
  onClose,
  title,
}: {
  rk: ResourceKey;
  id: string | null;
  item: FormValues | null;
  nextOrder: number;
  onClose: () => void;
  title: string;
}) {
  const def = RESOURCES[rk];
  const fields = def.fields as readonly AdminField[];
  const defaults = useMemo(
    () => toFormValues(fields, item, item ? {} : { ...(fields.some((f) => f.key === 'order') ? { order: nextOrder } : {}) }),
    [fields, item, nextOrder],
  );
  const form = useForm<FormValues>({ defaultValues: defaults, resolver: zodResolver(def.schema), mode: 'onTouched' });
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const isAdmin = useIsAdmin();
  const [saving, setSaving] = useState(false);
  const [rootError, setRootError] = useState('');
  const dirty = form.formState.isDirty;

  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [dirty]);

  const close = async () => {
    if (dirty && !(await confirm('Discard your unsaved changes?', 'Discard'))) return;
    onClose();
  };

  const submit = form.handleSubmit(
    async (values) => {
      setSaving(true);
      setRootError('');
      try {
        const res = await api<FormValues>(id ? `/admin/${rk}/${id}` : `/admin/${rk}`, {
          method: id ? 'PUT' : 'POST',
          body: values,
        });
        await qc.invalidateQueries({ queryKey: ['list', `/admin/${rk}`] });
        void qc.invalidateQueries({ queryKey: ['all', rk] });
        void qc.invalidateQueries({ queryKey: qk.navCounts });
        qc.setQueryData(qk.item(`/admin/${rk}`, String(res.data.id)), res.data);
        toast(id ? 'Saved' : `${def.single.charAt(0).toUpperCase()}${def.single.slice(1)} created`);
        onClose();
      } catch (e) {
        if (e instanceof ApiError) {
          for (const [k, msg] of Object.entries(e.fields)) form.setError(k, { type: 'server', message: msg });
          setRootError(e.message);
        } else setRootError('Something went wrong. Please try again.');
      } finally {
        setSaving(false);
      }
    },
    () => {
      setRootError('Please fix the highlighted fields.');
    },
  );

  const remove = async () => {
    if (!id || !(await confirm(`Delete this ${def.single}? This cannot be undone.`))) return;
    try {
      await api(`/admin/${rk}/${id}`, { method: 'DELETE' });
      await qc.invalidateQueries({ queryKey: ['list', `/admin/${rk}`] });
      toast('Deleted', { icon: 'trash' });
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Delete failed', { tone: 'error' });
    }
  };

  return (
    <Dialog
      title={title}
      width={720}
      onClose={() => {
        void close();
      }}
      footer={
        <>
          {id && isAdmin ? (
            <button
              type="button"
              className="btn-plain btn-danger"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                void remove();
              }}
            >
              <Icon name="trash" size={14} /> Delete
            </button>
          ) : null}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              void close();
            }}
          >
            Cancel
          </button>
          <button type="submit" form="resource-form" className="btn-primary" disabled={saving}>
            {saving ? 'Saving…' : id ? 'Save changes' : 'Create'}
          </button>
        </>
      }
    >
      <FormProvider {...form}>
        <form
          id="resource-form"
          noValidate
          onSubmit={(e) => {
            void submit(e);
          }}
        >
          {rootError ? (
            <div className="notice notice--critical" role="alert" style={{ marginBottom: 12 }}>
              <Icon name="help" size={16} />
              <span>{rootError}</span>
            </div>
          ) : null}
          <FieldsGrid fields={fields} disabled={saving} />
        </form>
      </FormProvider>
    </Dialog>
  );
}
