/** Stockage du navigateur, avec repli en mémoire quand localStorage est interdit (navigation privée stricte). */
import { SaveStore } from '../save/save';
import { Options } from '../ui/menu';

const OPT_KEY = 'kevterra.options';

function safeStorage(): Storage | null {
  try { const s = window.localStorage; s.setItem('kevterra.test', '1'); s.removeItem('kevterra.test'); return s; } catch { return null; }
}

const memory = new Map<string, string>();
export const kv: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = safeStorage() ?? {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
};
export const store = new SaveStore(kv);

export function loadOptions(): Options {
  const def: Options = { radius: 0, sensitivity: 1, volume: 0.8, music: 0.5, autoJump: true, guide: false };
  try { return { ...def, ...JSON.parse(kv.getItem(OPT_KEY) ?? '{}') }; } catch { return def; }
}

export function saveOptions(o: Options): void {
  try { kv.setItem(OPT_KEY, JSON.stringify(o)); } catch { /* stockage plein ou interdit */ }
}
