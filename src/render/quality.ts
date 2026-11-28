/**
 * Qualité adaptative, sans Three.js ni DOM (testable) : mesure la durée des images
 * sur une fenêtre glissante et ajuste la résolution puis la distance de vue.
 * Baisse vite si l'image ralentit, remonte prudemment (hystérésis) quand elle redevient fluide.
 */

export interface Quality { radius: number; pixelRatio: number; budgetMs: number }

export interface QualityLimits {
  /** Plafond de résolution (devicePixelRatio déjà plafonné). */
  maxPixelRatio: number;
  minPixelRatio: number;
  /** Distance de vue choisie (en tronçons) : jamais dépassée. */
  maxRadius: number;
  minRadius: number;
}

export type QualityChange = 'pixelRatio' | 'radius' | null;

/** Plafond de devicePixelRatio : au-delà, le coût en pixels explose pour un gain invisible. */
export const DPR_CAP_MOBILE = 1.5;
export const DPR_CAP_DESKTOP = 2;

export function cappedPixelRatio(devicePixelRatio: number | undefined, mobile: boolean): number {
  const dpr = devicePixelRatio && isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(dpr, mobile ? DPR_CAP_MOBILE : DPR_CAP_DESKTOP);
}

export function initialQuality(mobile: boolean, devicePixelRatio: number | undefined, radius?: number): Quality {
  return {
    radius: radius ?? (mobile ? 4 : 6),
    pixelRatio: cappedPixelRatio(devicePixelRatio, mobile),
    budgetMs: mobile ? 5 : 8,
  };
}

const WINDOW = 90;
const MIN_SAMPLES = 60;
const EVAL_EVERY = 3;
/** Images plus longues que ceci (onglet revenu au premier plan, GC) : ignorées. */
const SPIKE = 0.25;
const SLOW_RES = 1 / 40;
const SLOW_RADIUS = 1 / 30;
const FAST = 1 / 55;
/** Fenêtres fluides consécutives exigées avant de remonter d'un cran. */
const RECOVER_AFTER = 2;
const STEP_PR = 0.2;

export class QualityGovernor {
  private samples = new Float32Array(WINDOW);
  private count = 0;
  private head = 0;
  private sum = 0;
  private timer = 0;
  private goodWindows = 0;

  constructor(readonly quality: Quality, public limits: QualityLimits) {}

  /** Moyenne de la fenêtre glissante (s). */
  get average(): number { return this.count ? this.sum / this.count : 0; }

  /** Change la distance choisie par le joueur (plafond et valeur courante). */
  setMaxRadius(r: number): void {
    this.limits.maxRadius = r;
    this.quality.radius = r;
    this.reset();
  }

  reset(): void {
    this.count = 0; this.head = 0; this.sum = 0; this.timer = 0; this.goodWindows = 0;
  }

  /** À appeler à chaque image ; renvoie ce qui a changé (au plus un cran par évaluation). */
  sample(dt: number): QualityChange {
    if (!(dt > 0) || dt > SPIKE) return null;
    if (this.count === WINDOW) this.sum -= this.samples[this.head];
    else this.count++;
    this.samples[this.head] = dt;
    this.sum += dt;
    this.head = (this.head + 1) % WINDOW;
    this.timer += dt;
    if (this.timer < EVAL_EVERY || this.count < MIN_SAMPLES) return null;
    this.timer = 0;
    return this.evaluate(this.average);
  }

  private evaluate(avg: number): QualityChange {
    const q = this.quality, l = this.limits;
    if (avg > SLOW_RES && q.pixelRatio > l.minPixelRatio + 1e-6) {
      this.goodWindows = 0;
      q.pixelRatio = Math.max(l.minPixelRatio, round(q.pixelRatio - STEP_PR));
      return 'pixelRatio';
    }
    if (avg > SLOW_RADIUS && q.radius > l.minRadius) {
      this.goodWindows = 0;
      q.radius--;
      return 'radius';
    }
    if (avg < FAST) {
      if (++this.goodWindows < RECOVER_AFTER) return null;
      this.goodWindows = 0;
      // On rend d'abord la distance (la plus visible), puis la netteté.
      if (q.radius < l.maxRadius) { q.radius++; return 'radius'; }
      if (q.pixelRatio < l.maxPixelRatio - 1e-6) { q.pixelRatio = Math.min(l.maxPixelRatio, round(q.pixelRatio + STEP_PR)); return 'pixelRatio'; }
      return null;
    }
    this.goodWindows = 0;
    return null;
  }
}

const round = (v: number): number => Math.round(v * 100) / 100;
