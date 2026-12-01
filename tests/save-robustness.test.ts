import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { checksum, decodeEdits, encodeEdits } from '../src/save/codec';
import { BACKUP_KEY, KV, MIGRATIONS, SAVE_KEY, SAVE_VERSION, SaveStore, decode, encode, restore, snapshot } from '../src/save/save';
import { B } from '../src/world/blocks';
import { CHUNK_VOL } from '../src/world/constants';

class MemKV implements KV {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}
/** Stockage interdit (navigation privée stricte, politique d'entreprise) : tout lève. */
const forbidden: KV = {
  getItem: () => { throw new Error('SecurityError'); },
  setItem: () => { throw new Error('SecurityError'); },
  removeItem: () => { throw new Error('SecurityError'); },
};

function game(seed = 77): Game {
  const g = new Game(seed);
  g.inv.add('pioche_pierre', 1);
  g.inv.add('planches', 12);
  g.world.set(4, 55, 4, B.Lanterne);
  g.stats['recolte:tronc'] = 4;
  g.lit[0] = true;
  return g;
}
/** Réécrit les données d'une enveloppe valide (avec une somme correcte). */
const tamper = (text: string, f: (d: Record<string, unknown>) => void, v?: number): string => {
  const env = JSON.parse(text);
  const d = JSON.parse(env.data);
  f(d);
  env.data = JSON.stringify(d);
  env.sum = checksum(env.data);
  if (v !== undefined) env.v = v;
  return JSON.stringify(env);
};

describe('sauvegarde : version', () => {
  it('chaque sauvegarde porte la version courante', () => {
    expect(JSON.parse(encode(snapshot(game(), 0))).v).toBe(SAVE_VERSION);
  });
  it('chaque ancienne version a sa migration (chaîne complète jusqu’à la courante)', () => {
    for (let v = 1; v < SAVE_VERSION; v++) expect(typeof MIGRATIONS[v], `v${v}`).toBe('function');
  });
  it('une v1 minimale (sans semis, cinq phares) est migrée et validée', () => {
    const text = tamper(encode(snapshot(game(), 0)), (d) => { delete d.crops; d.lit = [true, false, false, false, false]; }, 1);
    const d = decode(text);
    expect(d.lit).toHaveLength(6);
    expect(d.crops).toEqual({});
    expect(d.inventory.some((s) => s?.item === 'eclat_aurore')).toBe(false); // Sommet éteint : pas d'éclat
  });
  it('une v2 (avant le premier geste guidé) est migrée : monde déjà commencé, la main ne revient pas', () => {
    const text = tamper(encode(snapshot(game(), 0)), (d) => { delete d.guide; }, 2);
    expect(decode(text).guide).toBe(true);
    expect(restore(decode(text)).guideDone).toBe(true);
  });
  it('le drapeau du premier geste fait l’aller-retour, et un champ abîmé vaut « pas encore appris »', () => {
    const g = game();
    expect(decode(encode(snapshot(g, 0))).guide).toBe(false);
    g.guideDone = true;
    expect(restore(decode(encode(snapshot(g, 0)))).guideDone).toBe(true);
    expect(decode(tamper(encode(snapshot(g, 0)), (d) => { d.guide = 'oui'; })).guide).toBe(false);
  });
  it('une v1 au sac plein dont le Sommet brille reçoit quand même son éclat d’aurore', () => {
    const text = tamper(encode(snapshot(game(), 0)), (d) => {
      d.lit = [true, true, true, true, true];
      d.inventory = new Array(36).fill(0).map(() => ({ item: 'pierre', n: 64 }));
    }, 1);
    // L'éclat ajouté en 37e case est retiré par la validation (36 cases) : la migration ne doit pas planter.
    expect(() => decode(text)).not.toThrow();
  });
  it('une version future ou négative est refusée', () => {
    const ok = encode(snapshot(game(), 0));
    expect(() => decode(tamper(ok, () => {}, SAVE_VERSION + 1))).toThrow(/plus récente/);
    expect(() => decode(tamper(ok, () => {}, -1))).toThrow(/Migration manquante/);
  });
});

describe('sauvegarde : corruption', () => {
  const good = () => encode(snapshot(game(), 3));
  const cases: [string, (t: string) => string][] = [
    ['texte vide', () => ''],
    ['JSON tronqué', (t) => t.slice(0, t.length / 2)],
    ['un caractère modifié', (t) => t.replace('\\"seed\\"', '\\"seex\\"')],
    ['enveloppe sans données', () => JSON.stringify({ v: SAVE_VERSION, sum: '0' })],
    ['données non JSON', () => { const data = 'pas du json'; return JSON.stringify({ v: SAVE_VERSION, sum: checksum(data), data }); }],
    ['null', () => 'null'],
    ['tableau', () => '[]'],
    ['joueur manquant', (t) => tamper(t, (d) => { delete d.player; })],
    ['position NaN', (t) => tamper(t, (d) => { (d.player as Record<string, unknown>).x = 'NaN'; })],
    ['graine absente', (t) => tamper(t, (d) => { delete d.seed; })],
    ['modifications illisibles', (t) => tamper(t, (d) => { d.edits = { '0,0': '%%%' }; })],
    ['bloc hors registre', (t) => tamper(t, (d) => { d.edits = { '0,0': encodeEdits(new Map([[5, 250]])) }; })],
    ['index hors tronçon', (t) => tamper(t, (d) => { d.edits = { '0,0': encodeEdits(new Map([[CHUNK_VOL + 3, 1]])) }; })],
  ];
  for (const [name, corrupt] of cases) {
    it(`refuse : ${name}`, () => { expect(() => decode(corrupt(good()))).toThrow(); });
    it(`retombe sur le secours : ${name}`, () => {
      const kv = new MemKV();
      kv.setItem(BACKUP_KEY, good());
      kv.setItem(SAVE_KEY, corrupt(good()));
      const r = new SaveStore(kv).read();
      expect(r?.fromBackup).toBe(true);
      expect(r?.data.seed).toBe(77);
    });
  }
  it('principal et secours corrompus : partie neuve plutôt qu’un plantage', () => {
    const kv = new MemKV();
    kv.setItem(SAVE_KEY, '{oups');
    kv.setItem(BACKUP_KEY, 'null');
    expect(new SaveStore(kv).read()).toBeNull();
  });
  it('ignore les clés de coffre et de semis mal formées au lieu de tout refuser', () => {
    const d = decode(tamper(good(), (x) => {
      x.chests = { 'pas,une,clé': [], '1,2,3': [{ item: 'pierre', n: 2 }], '4,5,6': 'oups' };
      x.crops = { 'a,b,c': 3, '1,60,1': 12, '2,61,2': 'x' };
      x.stats = { ok: 3, mauvais: 'x', infini: null };
    }));
    expect(Object.keys(d.chests)).toEqual(['1,2,3']);
    expect(d.crops).toEqual({ '1,60,1': 12 });
    expect(d.stats).toEqual({ ok: 3 });
  });
});

describe('sauvegarde : stockage indisponible ou plein', () => {
  it('stockage interdit : la lecture renvoie null sans lever', () => {
    const st = new SaveStore(forbidden);
    expect(st.read()).toBeNull();
    expect(st.exists()).toBe(false);
    expect(() => st.clear()).not.toThrow();
  });
  it('stockage interdit : l’écriture lève (l’appelant prévient le joueur) sans rien casser', () => {
    expect(() => new SaveStore(forbidden).write(snapshot(game(), 0))).toThrow();
  });
  it('quota dépassé pendant l’écriture : la sauvegarde précédente reste lisible', () => {
    const kv = new MemKV();
    const st = new SaveStore(kv);
    st.write(snapshot(game(), 10));
    const full: KV = { ...kv, getItem: (k) => kv.getItem(k), removeItem: (k) => kv.removeItem(k),
      setItem: (k, v) => { if (k === SAVE_KEY) throw new Error('QuotaExceededError'); kv.setItem(k, v); } };
    const g = game(); g.time = 999;
    expect(() => new SaveStore(full).write(snapshot(g, 20))).toThrow();
    const r = st.read();
    expect(r?.data.playSeconds).toBe(10);
  });
  it('la copie de secours est toujours la précédente sauvegarde valide', () => {
    const kv = new MemKV();
    const st = new SaveStore(kv);
    for (let i = 1; i <= 3; i++) st.write(snapshot(game(), i));
    expect(decode(kv.getItem(SAVE_KEY)!).playSeconds).toBe(3);
    expect(decode(kv.getItem(BACKUP_KEY)!).playSeconds).toBe(2);
  });
});

describe('sauvegarde : taille et fidélité', () => {
  it('un monde neuf tient en quelques kilo-octets', () => {
    expect(encode(snapshot(new Game(1), 0)).length).toBeLessThan(4000);
  });
  it('20 000 blocs modifiés tiennent sous 200 ko (bien en deçà des ~5 Mo de localStorage)', () => {
    const g = new Game(3);
    let n = 0;
    for (let cx = 0; cx < 5 && n < 20000; cx++) for (let y = 40; y < 60 && n < 20000; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16 && n < 20000; x++) {
      g.world.set(cx * 16 + x, y, z, (x + y + z) % 2 ? B.Brique : B.Verre); n++;
    }
    const text = encode(snapshot(g, 0));
    expect(text.length).toBeLessThan(200_000);
    expect(decode(text).edits).toBeTruthy();
  });
  it('le codec supporte un tronçon entièrement modifié', () => {
    const m = new Map<number, number>();
    for (let i = 0; i < CHUNK_VOL; i++) m.set(i, i % 50);
    expect(decodeEdits(encodeEdits(m))).toEqual(m);
  });
  it('sauver → restaurer → sauver donne la même chose (hors horodatage)', () => {
    const g = game();
    g.chest(1, 61, 1).slots[0] = { item: 'azurite', n: 3 };
    g.farm.crops.set('2,60,2', 42);
    const a = snapshot(g, 7);
    const b = snapshot(restore(decode(encode(a))), 7);
    expect({ ...b, savedAt: 0 }).toEqual({ ...a, savedAt: 0 });
  });
  it('les blocs restaurés sont bien ceux du monde sauvegardé', () => {
    const g = game();
    const r = restore(decode(encode(snapshot(g, 0))));
    expect(r.world.get(4, 55, 4)).toBe(B.Lanterne);
    expect(r.world.get(100, 30, 100)).toBe(g.world.get(100, 30, 100));
  });
});
