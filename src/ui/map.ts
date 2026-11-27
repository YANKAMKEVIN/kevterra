/** Carte vue du dessus des tronçons explorés (couleur de la surface). */
import { Game } from '../game/game';
import { PHARES } from '../game/phares';
import { BLOCKS, B } from '../world/blocks';
import { CHUNK, HEIGHT, idx } from '../world/constants';

const COL: Record<number, [number, number, number]> = {
  [B.Herbe]: [91, 170, 70], [B.Terre]: [138, 90, 59], [B.Pierre]: [125, 127, 136], [B.Sable]: [227, 201, 138], [B.Eau]: [55, 121, 194],
  [B.Feuilles]: [56, 125, 52], [B.Neige]: [240, 244, 252], [B.NeigeHerbe]: [228, 236, 246], [B.Glace]: [159, 214, 242], [B.Gres]: [217, 168, 106],
  [B.Mousse]: [58, 125, 85], [B.FeuillesSaule]: [74, 125, 68], [B.Gravier]: [125, 118, 113], [B.Basalte]: [74, 70, 83], [B.Cactus]: [79, 154, 67],
};

export class MapCache {
  private tiles = new Map<string, ImageData>();

  capture(g: Game): void {
    for (const [k, c] of g.world.chunks) {
      if (this.tiles.has(k) && c.rev === 0) continue;
      const img = new ImageData(CHUNK, CHUNK);
      for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
        let y = HEIGHT - 1;
        let b = 0;
        for (; y > 0; y--) { b = c.blocks[idx(x, y, z)]; if (b !== B.Air && BLOCKS[b].shape !== 'cross') break; }
        const base = COL[b] ?? [140, 130, 120];
        const shade = 0.75 + (y / HEIGHT) * 0.5;
        const i = (z * CHUNK + x) * 4;
        img.data[i] = Math.min(255, base[0] * shade); img.data[i + 1] = Math.min(255, base[1] * shade); img.data[i + 2] = Math.min(255, base[2] * shade); img.data[i + 3] = 255;
      }
      this.tiles.set(k, img);
    }
  }

  draw(cv: HTMLCanvasElement, g: Game, radius = 160): void {
    this.capture(g);
    const size = radius * 2;
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#10141c';
    ctx.fillRect(0, 0, size, size);
    const ox = Math.floor(g.body.x) - radius, oz = Math.floor(g.body.z) - radius;
    for (const [k, img] of this.tiles) {
      const [cx, cz] = k.split(',').map(Number);
      const px = cx * CHUNK - ox, pz = cz * CHUNK - oz;
      if (px < -CHUNK || pz < -CHUNK || px > size || pz > size) continue;
      ctx.putImageData(img, px, pz);
    }
    g.world.gen.sites.forEach((s, i) => {
      const unlocked = i <= g.compassTarget() || g.lit[i] || g.compassTarget() < 0;
      if (!unlocked) return;
      let px = s.x - ox, pz = s.z - oz;
      const out = px < 4 || pz < 4 || px > size - 4 || pz > size - 4;
      px = Math.max(5, Math.min(size - 5, px)); pz = Math.max(5, Math.min(size - 5, pz));
      ctx.fillStyle = PHARES[i].couleur;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px, pz, out ? 3.5 : 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (g.lit[i]) { ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(px, pz, 8, 0, Math.PI * 2); ctx.stroke(); }
    });
    ctx.save();
    ctx.translate(radius, radius);
    ctx.rotate(-g.yaw);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
