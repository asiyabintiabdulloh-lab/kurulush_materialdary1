'use client';

import { create } from 'zustand';
import type { GateData } from '@/lib/gate';

/** Formadagi qiymatlar: sonlar va telefonlar yozilayotgan paytda matn ko'rinishida turadi */
export interface GateForm {
  /** null — yangi zakaz */
  id: number | null;
  /** Mijozga yuborilgan zakaz tahrirlanmoqda */
  sent: boolean;
  craftsman_id: number | null;
  data: { [K in keyof GateData]: GateData[K] extends string ? GateData[K] : GateData[K] | string };
}

interface GateState {
  userId: number | null;
  /** Oyna tasodifan yopilsa ham yozilganlar shu yerda qoladi */
  form: GateForm | null;
  formOpen: boolean;
  detailId: number | null;
  /** Usta hali ko'rmagan tasdiqlar soni */
  unseen: number;
  /** O'zgarsa — ro'yxat qayta yuklanadi */
  revision: number;
  reset: (userId: number) => void;
  bump: () => void;
}

const EMPTY = { form: null, formOpen: false, detailId: null, unseen: 0 };

export const useGateStore = create<GateState>()((set) => ({
  userId: null,
  ...EMPTY,
  revision: 0,
  reset: (userId) => set((s) => (s.userId === userId ? s : { ...EMPTY, userId })),
  bump: () => set((s) => ({ revision: s.revision + 1 })),
}));
