'use client';

import { useCallback, useEffect, useState } from 'react';
import { Search, ShieldCheck, UserCog, UserMinus, Ban } from 'lucide-react';
import clsx from 'clsx';
import { useKept } from '@/lib/useKept';
import { api } from '@/lib/api';
import { haptic, confirmDialog } from '@/lib/telegram';
import { roleLabel, userName } from '@/lib/format';
import { useT } from '@/lib/i18n';
import type { Role, User } from '@/lib/types';
import { useAppStore } from '@/store/useAppStore';
import { Segmented, Skeleton } from '../ui/Field';

/** Admin: ishchilarga dostup berish / olish */
export function StaffManager() {
  const t = useT();
  const me = useAppStore((s) => s.user)!;
  const toast = useAppStore((s) => s.toast);
  const [filter, setFilter] = useState<'team' | 'client'>('team');
  const [q, setQ] = useState('');
  const [users, setUsers] = useKept<User[] | null>(`users:${filter}:${q}`, null);

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ users: User[] }>('/users', { q: q.trim() || undefined, role: filter === 'client' ? 'client' : undefined });
      setUsers(filter === 'team' ? r.users.filter((u) => u.role !== 'client') : r.users);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }, [q, filter, toast, setUsers]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  const setRole = async (u: User, role: Role) => {
    const name = userName(u);
    const text = t(role === 'staff' ? 'staff.confirmStaff' : role === 'admin' ? 'staff.confirmAdmin' : 'staff.confirmRevoke', { name });
    if (!(await confirmDialog(text))) return;
    try {
      await api.patch(`/users/${u.id}/role`, { role });
      haptic.success();
      toast(t('staff.roleUpdated'), 'ok');
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const toggleActive = async (u: User) => {
    if (!(await confirmDialog(t(u.is_active ? 'staff.confirmBlock' : 'staff.confirmUnblock', { name: userName(u) })))) return;
    try {
      await api.patch(`/users/${u.id}/active`, { is_active: !u.is_active });
      load();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-graphite/[0.04] p-3 text-[12.5px] leading-snug text-graphite/70">
        {t('staff.hint')}
      </div>
      <Segmented
        value={filter}
        onChange={setFilter}
        size="sm"
        options={[
          { value: 'team', label: t('staff.team') },
          { value: 'client', label: t('staff.clients') },
        ]}
      />
      <div className="glass flex items-center gap-2 rounded-2xl px-3.5">
        <Search className="h-4 w-4 text-steel" />
        <input className="h-11 flex-1 bg-transparent text-[15px] outline-none" placeholder={t('staff.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {!users ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="divide-y divide-black/[0.04] overflow-hidden rounded-2xl bg-white/60">
          {users.length === 0 && <div className="p-4 text-center text-[13px] text-steel">{t('staff.nobody')}</div>}
          {users.map((u) => (
            <div key={u.id} className={clsx('flex items-center gap-3 px-3.5 py-3', !u.is_active && 'opacity-50')}>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-graphite/10 text-[15px] font-semibold">
                {u.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.photo_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  (u.first_name ?? '?').slice(0, 1)
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold">{userName(u)}</div>
                <div className="truncate text-[12px] text-steel">
                  {roleLabel(u.role)}
                  {u.username ? ` · @${u.username}` : ''} · ID {u.telegram_id}
                </div>
              </div>
              {u.id !== me.id && (
                <div className="flex shrink-0 items-center gap-1">
                  {u.role === 'client' && (
                    <button onClick={() => setRole(u, 'staff')} className="chip bg-graphite !py-1.5 text-white">
                      <UserCog className="h-3.5 w-3.5" /> {t('staff.makeStaff')}
                    </button>
                  )}
                  {u.role === 'staff' && (
                    <>
                      <button aria-label={t('staff.makeAdmin')} onClick={() => setRole(u, 'admin')} className="rounded-full bg-bronze-100 p-2 text-bronze-700">
                        <ShieldCheck className="h-4 w-4" />
                      </button>
                      <button aria-label={t('staff.revoke')} onClick={() => setRole(u, 'client')} className="rounded-full bg-danger/10 p-2 text-danger">
                        <UserMinus className="h-4 w-4" />
                      </button>
                    </>
                  )}
                  {u.role === 'admin' && (
                    <button aria-label={t('staff.demote')} onClick={() => setRole(u, 'staff')} className="rounded-full bg-black/[0.05] p-2 text-graphite/70">
                      <UserMinus className="h-4 w-4" />
                    </button>
                  )}
                  <button aria-label={u.is_active ? t('staff.block') : t('staff.unblock')} onClick={() => toggleActive(u)} className="p-2 text-steel">
                    <Ban className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
