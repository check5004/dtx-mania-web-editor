// この PC の名前（記録と知らせに出すだけ。役割は決めない）：名前の例と、ほかの PC と重ならないはじめの名前。
import { tr } from '../i18n';
import type { PcInfo } from './types';

/** この PC の名前の例（役割でなく、PC の形・置き場所の名前） */
export function nameChips(): string[] {
  return [tr('デスクトップ', 'Desktop'), tr('ノートPC', 'Laptop'), tr('リビングPC', 'Living room PC')];
}

export const nameKey = (n: string) => n.trim().toLowerCase();

/** ほかの PC と重ならない、はじめの名前（例から。全部使っていれば「PC 2」…） */
export function freeName(others: readonly Pick<PcInfo, 'name'>[]): string {
  const used = new Set(others.map((p) => nameKey(p.name)));
  const free = nameChips().find((n) => !used.has(nameKey(n)));
  if (free) return free;
  for (let i = 2; ; i++) if (!used.has(nameKey(`PC ${i}`))) return `PC ${i}`;
}

/** 同じ名前のほかの PC（印で見分けるので同期はできる。記録で見分けにくい） */
export function twinOf<T extends Pick<PcInfo, 'name'>>(name: string, others: readonly T[]): T | undefined {
  const k = nameKey(name);
  return k ? others.find((p) => nameKey(p.name) === k) : undefined;
}

/** 出す名前の例（ほかの PC が使っていない物。いま入っている名前は出す） */
export function freeChips(current: string, others: readonly Pick<PcInfo, 'name'>[]): string[] {
  return nameChips().filter((n) => n === current || !others.some((p) => nameKey(p.name) === nameKey(n)));
}
