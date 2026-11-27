/**
 * Sauvegarde versionnée : enveloppe { v, sum, data }, double emplacement
 * (principal + secours), migrations successives et validation stricte.
 */
import { Game } from '../game/game';
import { SLOTS } from '../game/inventory';
import { isItem } from '../game/items';
import { BLOCK_COUNT } from '../world/blocks';
import { CHUNK_VOL } from '../world/constants';
import { checksum, decodeEdits, encodeEdits } from './codec';

export const SAVE_VERSION = 1;

export interface SaveData {
  seed: number;
  time: number;
  player: { x: number; y: number; z: number; yaw: number; pitch: number; health: number; selected: number };
  inventory: ({ item: string; n: number } | null)[];
  stats: Record<string, number>;
  done: string[];
  lit: boolean[];
  edits: Record<string, string>;
  chests: Record<string, ({ item: string; n: number } | null)[]>;
  playSeconds: number;
  savedAt: number;
}

interface Envelope { v: number; sum: string; data: string }

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

/** Migrations : MIGRATIONS[n] transforme une sauvegarde v(n) en v(n+1). */
export const MIGRATIONS: Record<number, (d: Record<string, unknown>) => Record<string, unknown>> = {};

export function snapshot(g: Game, playSeconds: number): SaveData {
  const edits: Record<string, string> = {};
  for (const [k, m] of g.world.edits) if (m.size) edits[k] = encodeEdits(m);
  const b = g.body;
  return {
    seed: g.seed, time: g.time,
    player: { x: b.x, y: b.y, z: b.z, yaw: g.yaw, pitch: g.pitch, health: g.health, selected: g.selected },
    inventory: g.inv.slots.map((s) => (s ? { item: s.item, n: s.n } : null)),
    stats: { ...g.stats }, done: [...g.done], lit: [...g.lit], edits, playSeconds, savedAt: Date.now(),
    chests: Object.fromEntries([...g.chests].map(([k, v]) => [k, v.map((s) => (s ? { ...s } : null))])),
  };
}

const num = (v: unknown, name: string): number => {
  if (typeof v !== 'number' || !isFinite(v)) throw new Error(`Champ invalide : ${name}`);
  return v;
};

/** Vérifie la forme et nettoie (objets inconnus retirés, bornes appliquées). */
export function validate(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') throw new Error('Sauvegarde vide');
  const d = raw as Record<string, unknown>;
  const p = d.player as Record<string, unknown>;
  if (!p || typeof p !== 'object') throw new Error('Joueur manquant');
  const inv = Array.isArray(d.inventory) ? d.inventory : [];
  const cleanSlots = (arr: unknown[], size: number) => new Array(size).fill(null).map((_, i) => {
    const s = arr[i] as { item?: unknown; n?: unknown } | null;
    if (!s || typeof s.item !== 'string' || !isItem(s.item) || typeof s.n !== 'number' || s.n < 1) return null;
    return { item: s.item, n: Math.min(64, Math.floor(s.n)) };
  });
  const inventory = cleanSlots(inv, SLOTS);
  const chests: SaveData['chests'] = {};
  for (const [k, v] of Object.entries((d.chests as object) ?? {})) {
    if (/^-?\d+,-?\d+,-?\d+$/.test(k) && Array.isArray(v)) chests[k] = cleanSlots(v, 27);
  }
  const stats: Record<string, number> = {};
  for (const [k, v] of Object.entries((d.stats as object) ?? {})) if (typeof v === 'number' && isFinite(v)) stats[k] = v;
  const edits: Record<string, string> = {};
  for (const [k, v] of Object.entries((d.edits as object) ?? {})) {
    if (!/^-?\d+,-?\d+$/.test(k) || typeof v !== 'string') continue;
    const m = decodeEdits(v);
    for (const [i, b] of m) if (i < 0 || i >= CHUNK_VOL || b >= BLOCK_COUNT) throw new Error('Bloc hors limites');
    edits[k] = v;
  }
  const lit = Array.isArray(d.lit) ? d.lit.slice(0, 5).map(Boolean) : [];
  while (lit.length < 5) lit.push(false);
  return {
    seed: num(d.seed, 'seed') >>> 0,
    time: Math.max(0, num(d.time, 'time')),
    player: {
      x: num(p.x, 'x'), y: num(p.y, 'y'), z: num(p.z, 'z'), yaw: num(p.yaw, 'yaw'), pitch: num(p.pitch, 'pitch'),
      health: Math.max(1, Math.min(20, num(p.health, 'health'))), selected: Math.max(0, Math.min(8, Math.floor(num(p.selected, 'selected')))),
    },
    inventory, stats,
    done: Array.isArray(d.done) ? d.done.filter((x): x is string => typeof x === 'string') : [],
    lit, edits, chests,
    playSeconds: typeof d.playSeconds === 'number' ? d.playSeconds : 0,
    savedAt: typeof d.savedAt === 'number' ? d.savedAt : 0,
  };
}

export function restore(d: SaveData): Game {
  const g = new Game(d.seed);
  for (const [k, v] of Object.entries(d.edits)) g.world.edits.set(k, decodeEdits(v));
  g.world.chunks.clear(); // le constructeur a pu générer le tronçon de départ avant les modifications
  g.time = d.time;
  g.teleport(d.player.x, d.player.y, d.player.z);
  g.yaw = d.player.yaw; g.pitch = d.player.pitch; g.health = d.player.health; g.selected = d.player.selected;
  g.inv.slots = d.inventory.map((s) => (s ? { ...s } : null));
  g.stats = { ...d.stats };
  g.done = new Set(d.done);
  g.lit = [...d.lit];
  for (const [k, v] of Object.entries(d.chests)) g.chests.set(k, v.map((s) => (s ? { ...s } : null)));
  return g;
}

export function encode(d: SaveData): string {
  const data = JSON.stringify(d);
  const env: Envelope = { v: SAVE_VERSION, sum: checksum(data), data };
  return JSON.stringify(env);
}

export function decode(text: string): SaveData {
  const env = JSON.parse(text) as Envelope;
  if (typeof env.v !== 'number' || typeof env.data !== 'string') throw new Error('Enveloppe invalide');
  if (checksum(env.data) !== env.sum) throw new Error('Somme de contrôle incorrecte');
  if (env.v > SAVE_VERSION) throw new Error(`Sauvegarde d'une version plus récente (${env.v})`);
  let raw = JSON.parse(env.data) as Record<string, unknown>;
  for (let v = env.v; v < SAVE_VERSION; v++) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Migration manquante v${v}`);
    raw = m(raw);
  }
  return validate(raw);
}

export const SAVE_KEY = 'kevterra.monde';
export const BACKUP_KEY = 'kevterra.monde.secours';

export class SaveStore {
  constructor(private kv: KV) {}

  /** Écrit la sauvegarde ; l'ancienne version valide passe en secours. */
  write(d: SaveData): void {
    const text = encode(d);
    decode(text); // relecture de contrôle avant d'écraser quoi que ce soit
    const prev = this.kv.getItem(SAVE_KEY);
    if (prev) {
      try { decode(prev); this.kv.setItem(BACKUP_KEY, prev); } catch { /* ancienne sauvegarde corrompue : on ne l'archive pas */ }
    }
    this.kv.setItem(SAVE_KEY, text);
  }

  /** Charge la sauvegarde principale, sinon le secours. */
  read(): { data: SaveData; fromBackup: boolean } | null {
    for (const [key, fromBackup] of [[SAVE_KEY, false], [BACKUP_KEY, true]] as const) {
      const t = this.kv.getItem(key);
      if (!t) continue;
      try { return { data: decode(t), fromBackup }; } catch { /* essaie le suivant */ }
    }
    return null;
  }

  exists(): boolean { return this.read() !== null; }

  clear(): void { this.kv.removeItem(SAVE_KEY); this.kv.removeItem(BACKUP_KEY); }
}
