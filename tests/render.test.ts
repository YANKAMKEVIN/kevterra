import { describe, expect, it } from 'vitest';
import { computeLight } from '../src/render/light';
import { meshRegion } from '../src/render/mesher';
import { PAD, RVOL, ridx } from '../src/render/region';
import { B } from '../src/world/blocks';

const empty = () => new Uint8Array(RVOL);

describe('maillage', () => {
  it('un bloc isolé donne 6 faces', () => {
    const r = empty();
    r[ridx(PAD + 3, 40, PAD + 3)] = B.Pierre;
    const m = meshRegion(r);
    expect(m.solid.index.length).toBe(6 * 6);
    expect(m.solid.pos.length).toBe(6 * 4 * 3);
  });
  it('deux blocs collés masquent leurs faces communes', () => {
    const r = empty();
    r[ridx(PAD + 3, 40, PAD + 3)] = B.Pierre;
    r[ridx(PAD + 4, 40, PAD + 3)] = B.Pierre;
    expect(meshRegion(r).solid.index.length).toBe(10 * 6);
  });
  it('l’eau va dans un maillage séparé', () => {
    const r = empty();
    r[ridx(PAD, 20, PAD)] = B.Eau;
    const m = meshRegion(r);
    expect(m.water.index.length).toBe(36);
    expect(m.solid.index.length).toBe(0);
  });
  it('les plantes sont des quads croisés', () => {
    const r = empty();
    r[ridx(PAD + 1, 30, PAD + 1)] = B.Fleur;
    expect(meshRegion(r).solid.index.length).toBe(4 * 6);
  });
  it('seuls les blocs du tronçon central sont maillés', () => {
    const r = empty();
    r[ridx(0, 30, 0)] = B.Pierre;
    expect(meshRegion(r).solid.index.length).toBe(0);
  });
});

describe('lumière', () => {
  it('le ciel éclaire l’extérieur, une grotte fermée reste sombre, une lanterne éclaire', () => {
    const r = empty();
    for (let x = 0; x < 32; x++) for (let z = 0; z < 32; z++) for (let y = 0; y < 50; y++) r[ridx(x, y, z)] = B.Pierre;
    r[ridx(16, 20, 16)] = B.Air;
    r[ridx(17, 20, 16)] = B.Air;
    r[ridx(20, 25, 20)] = B.Air;
    r[ridx(20, 25, 21)] = B.Lanterne;
    const sky = new Uint8Array(RVOL), blk = new Uint8Array(RVOL);
    computeLight(r, sky, blk);
    expect(sky[ridx(10, 60, 10)]).toBe(15);
    expect(sky[ridx(16, 20, 16)]).toBe(0);
    expect(blk[ridx(20, 25, 20)]).toBe(13);
  });
});
