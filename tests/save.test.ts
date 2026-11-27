import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { checksum, decodeEdits, encodeEdits } from '../src/save/codec';
import { BACKUP_KEY, KV, MIGRATIONS, SAVE_KEY, SAVE_VERSION, SaveStore, decode, encode, restore, snapshot } from '../src/save/save';
import { B } from '../src/world/blocks';

class MemKV implements KV {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

function played(): Game {
  const g = new Game(1234);
  g.inv.add('pioche_fer', 1);
  g.inv.add('lingot_cuivre', 7);
  g.world.set(5, 50, 5, B.Brique);
  g.world.set(-20, 41, 33, B.Air);
  g.world.set(300, 70, -300, B.Lanterne);
  g.stats['recolte:tronc'] = 9;
  g.checkQuests();
  g.lit[0] = true;
  g.time = 1234.5;
  g.teleport(10.5, 60, -3.25);
  g.health = 13;
  g.chest(1, 2, 3).slots[4] = { item: 'azurite', n: 9 };
  return g;
}

describe('codec des modifications', () => {
  it('fait l’aller-retour, y compris grands index', () => {
    const m = new Map<number, number>([[0, 1], [5, 0], [24575, 38], [1000, 20]]);
    expect([...decodeEdits(encodeEdits(m))].sort((a, b) => a[0] - b[0])).toEqual([...m].sort((a, b) => a[0] - b[0]));
  });
  it('rejette des données tronquées', () => {
    const s = encodeEdits(new Map([[300, 3]]));
    const bytes = atob(s).slice(0, 1);
    expect(() => decodeEdits(btoa(bytes))).toThrow();
  });
  it('la somme de contrôle détecte une modification', () => {
    expect(checksum('abc')).not.toBe(checksum('abd'));
  });
});

describe('sauvegarde', () => {
  it('restaure fidèlement une partie', () => {
    const g = played();
    const d = decode(encode(snapshot(g, 3600)));
    const r = restore(d);
    expect(r.seed).toBe(1234);
    expect(r.world.get(5, 50, 5)).toBe(B.Brique);
    expect(r.world.get(-20, 41, 33)).toBe(B.Air);
    expect(r.world.get(300, 70, -300)).toBe(B.Lanterne);
    expect(r.inv.count('lingot_cuivre')).toBe(7);
    expect(r.inv.bestTier()).toBe(3);
    expect(r.done.has('bois')).toBe(true);
    expect(r.lit).toEqual([true, false, false, false, false, false]);
    expect(r.time).toBe(1234.5);
    expect(r.health).toBe(13);
    expect(r.body.x).toBe(10.5);
    expect(d.playSeconds).toBe(3600);
    expect(r.chests.get('1,2,3')![4]).toEqual({ item: 'azurite', n: 9 });
  });
  it('les modifications proches du départ survivent à la génération initiale', () => {
    const g = new Game(77);
    const s = g.world.gen.spawn;
    g.world.set(s.x, s.y - 1, s.z, B.Verre);
    const r = restore(decode(encode(snapshot(g, 0))));
    expect(r.world.get(s.x, s.y - 1, s.z)).toBe(B.Verre);
  });
  it('refuse une sauvegarde corrompue et retombe sur la copie de secours', () => {
    const kv = new MemKV();
    const st = new SaveStore(kv);
    const g = played();
    st.write(snapshot(g, 10));
    g.inv.add('azurite', 5);
    st.write(snapshot(g, 20));
    expect(kv.getItem(BACKUP_KEY)).not.toBeNull();
    kv.setItem(SAVE_KEY, kv.getItem(SAVE_KEY)!.replace('azurite', 'azuritf'));
    const r = st.read()!;
    expect(r.fromBackup).toBe(true);
    expect(r.data.playSeconds).toBe(10);
  });
  it('ignore un texte illisible', () => {
    const kv = new MemKV();
    kv.setItem(SAVE_KEY, '{pas du json');
    expect(new SaveStore(kv).read()).toBeNull();
  });
  it('refuse une version future', () => {
    const env = JSON.parse(encode(snapshot(played(), 0)));
    env.v = SAVE_VERSION + 1;
    expect(() => decode(JSON.stringify(env))).toThrow(/plus récente/);
  });
  it('applique les migrations successives', () => {
    const env = JSON.parse(encode(snapshot(played(), 0)));
    const data = JSON.parse(env.data);
    delete data.playSeconds;
    data.ancienChamp = 5;
    env.v = 0;
    env.data = JSON.stringify(data);
    env.sum = checksum(env.data);
    MIGRATIONS[0] = (d) => { const { ancienChamp, ...rest } = d as Record<string, unknown> & { ancienChamp: number }; return { ...rest, playSeconds: ancienChamp * 60 }; };
    try {
      expect(decode(JSON.stringify(env)).playSeconds).toBe(300);
    } finally { delete MIGRATIONS[0]; }
  });
  it('nettoie les objets inconnus et borne les valeurs', () => {
    const env = JSON.parse(encode(snapshot(played(), 0)));
    const data = JSON.parse(env.data);
    data.inventory[0] = { item: 'objet_inexistant', n: 3 };
    data.inventory[1] = { item: 'pierre', n: 999 };
    data.player.health = 500;
    env.data = JSON.stringify(data);
    env.sum = checksum(env.data);
    const d = decode(JSON.stringify(env));
    expect(d.inventory[0]).toBeNull();
    expect(d.inventory[1]!.n).toBe(64);
    expect(d.player.health).toBe(20);
  });
  it('n’écrase pas la sauvegarde si l’écriture produit des données invalides', () => {
    const kv = new MemKV();
    const st = new SaveStore(kv);
    st.write(snapshot(played(), 5));
    const before = kv.getItem(SAVE_KEY);
    const bad = snapshot(played(), 6);
    (bad as unknown as { seed: string }).seed = 'oups';
    expect(() => st.write(bad)).toThrow();
    expect(kv.getItem(SAVE_KEY)).toBe(before);
  });
});
