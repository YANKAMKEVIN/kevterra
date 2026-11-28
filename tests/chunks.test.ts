import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ChunkRenderer } from '../src/render/chunks';
import { meshRegion } from '../src/render/mesher';
import { extractRegion } from '../src/render/region';
import { B } from '../src/world/blocks';
import { CHUNK } from '../src/world/constants';
import { World } from '../src/world/world';

const make = (radius = 2) => {
  const w = new World(42);
  const r = new ChunkRenderer(w, new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial({ transparent: true }));
  r.radius = radius;
  return { w, r };
};
/** Construit tout (budget illimité). */
const settle = (r: ChunkRenderer, x = 8, z = 8) => { let n = 0; while (r.update(x, z, 1e9) > 0 && n++ < 50); };
/** Nombre de tronçons dans le disque de rayon r (comme ChunkRenderer). */
const disc = (rad: number) => { let n = 0; for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if (dx * dx + dz * dz <= (rad + 0.5) ** 2) n++; return n; };

describe('tronçons : pas de remaillage inutile', () => {
  it('construit le disque de vue une seule fois', () => {
    const { r } = make(2);
    settle(r);
    expect(r.loaded).toBe(disc(2));
    expect(r.meshedCount).toBe(disc(2));
  });
  it('ne remaille rien tant que rien ne change, même sur des centaines d’images', () => {
    const { r } = make(2);
    settle(r);
    const n = r.meshedCount;
    for (let i = 0; i < 500; i++) expect(r.update(8 + (i % 7) * 0.5, 8, 8)).toBe(0);
    expect(r.meshedCount).toBe(n);
  });
  it('un bloc modifié remaille son tronçon et le voisin dont l’éclairage dépend, pas plus', () => {
    const { w, r } = make(2);
    settle(r);
    const n = r.meshedCount;
    const y = w.surfaceY(3, 3) + 1;
    w.set(3, y, 3, B.Pierre); // près du bord ouest/nord : tronçon (0,0) + voisins (-1,0), (0,-1), (-1,-1)
    r.update(8, 8, 1e9);
    expect(r.meshedCount - n).toBe(4);
    const n2 = r.meshedCount;
    w.set(12, w.surfaceY(12, 12) + 1, 12, B.Brique); // près du bord est/sud
    r.update(8, 8, 1e9);
    expect(r.meshedCount - n2).toBe(4);
  });
  it('plusieurs modifications du même tronçon dans une image ne le remaillent qu’une fois', () => {
    const { w, r } = make(1);
    settle(r);
    const n = r.meshedCount;
    const y = w.surfaceY(3, 3) + 1;
    for (let i = 0; i < 5; i++) w.set(2, y + i, 2, B.Pierre);
    r.update(8, 8, 1e9);
    expect(r.meshedCount - n).toBeLessThanOrEqual(4);
  });
  it('poser le même bloc qu’avant ne déclenche rien', () => {
    const { w, r } = make(1);
    settle(r);
    const n = r.meshedCount;
    w.set(4, 1, 4, w.get(4, 1, 4));
    r.update(8, 8, 1e9);
    expect(r.meshedCount).toBe(n);
  });
  it('en avançant d’un tronçon, seule la nouvelle bande est construite et l’ancienne libérée', () => {
    const { r } = make(2);
    settle(r);
    const n = r.meshedCount;
    settle(r, 8 + CHUNK, 8);
    expect(r.meshedCount - n).toBe(5); // nouvelle colonne du disque de rayon 2
    // Les tronçons au-delà de rayon + 1 sont libérés.
    settle(r, 8 + CHUNK * 6, 8);
    expect(r.loaded).toBeLessThanOrEqual(disc(2) + 10);
  });
  it('respecte le budget : un seul tronçon par image quand le budget est nul', () => {
    const { r } = make(2);
    const before = r.meshedCount;
    const left = r.update(8, 8, 0);
    expect(r.meshedCount - before).toBe(1);
    expect(left).toBe(disc(2) - 1);
  });
  it('construit d’abord les tronçons les plus proches', () => {
    const { r } = make(3);
    r.update(8, 8, 0);
    const first = r.group.children[0];
    expect(first.position.x).toBe(0);
    expect(first.position.z).toBe(0);
  });
  it('changer la distance de vue construit ou libère ce qu’il faut', () => {
    const { r } = make(1);
    settle(r);
    r.radius = 3;
    settle(r);
    expect(r.loaded).toBe(disc(3));
    r.radius = 1;
    settle(r);
    expect(r.loaded).toBeLessThanOrEqual(disc(3));
    expect(r.update(8, 8, 8)).toBe(0);
  });
  it('clear libère toutes les géométries', () => {
    const { r } = make(1);
    settle(r);
    r.clear();
    expect(r.loaded).toBe(0);
    expect(r.group.children.length).toBe(0);
  });
});

describe('maillage d’un vrai tronçon', () => {
  it('est déterministe : même monde, même maillage', () => {
    const a = meshRegion(extractRegion(new World(7), 0, 0));
    const b = meshRegion(extractRegion(new World(7), 0, 0));
    expect(a.solid.index.length).toBeGreaterThan(0);
    expect(Buffer.from(a.solid.pos.buffer).equals(Buffer.from(b.solid.pos.buffer))).toBe(true);
    expect(Buffer.from(a.solid.light.buffer).equals(Buffer.from(b.solid.light.buffer))).toBe(true);
  });
  it('produit des tableaux cohérents (indices valides, lumière bornée, sommets dans le tronçon)', () => {
    const m = meshRegion(extractRegion(new World(42), 1, -2));
    for (const part of [m.solid, m.water]) {
      const nv = part.pos.length / 3;
      expect(part.uv.length).toBe(nv * 2);
      expect(part.light.length).toBe(nv * 3);
      expect(part.index.length % 6).toBe(0);
      let maxI = 0;
      for (const i of part.index) if (i > maxI) maxI = i;
      if (part.index.length) expect(maxI).toBeLessThan(nv);
      for (let i = 0; i < part.pos.length; i += 3) {
        expect(part.pos[i]).toBeGreaterThanOrEqual(0);
        expect(part.pos[i]).toBeLessThanOrEqual(CHUNK);
        expect(part.pos[i + 2]).toBeGreaterThanOrEqual(0);
        expect(part.pos[i + 2]).toBeLessThanOrEqual(CHUNK);
      }
      for (const l of part.light) { expect(l).toBeGreaterThanOrEqual(0); expect(l).toBeLessThanOrEqual(1.0001); }
    }
  });
  it('un tronçon tout en sous-sol (bloc retiré au milieu) n’expose que la cavité', () => {
    const w = new World(42);
    const before = meshRegion(extractRegion(w, 0, 0)).solid.index.length;
    w.set(8, 5, 8, B.Air);
    const after = meshRegion(extractRegion(w, 0, 0)).solid.index.length;
    // Creuser un bloc enfoui ajoute au plus 6 faces (moins si une grotte le touchait déjà).
    expect(after - before).toBeLessThanOrEqual(6 * 6);
  });
});
