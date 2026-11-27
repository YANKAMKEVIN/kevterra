/** Point d'entrée navigateur : écrans, boucle de jeu à pas fixe, sauvegarde automatique. */
import './ui/style.css';
import { Audio } from './audio/audio';
import { Bot } from './bot/bot';
import { seedFromText } from './core/rng';
import { Recipe } from './game/crafting';
import { Game, GameEvent } from './game/game';
import { item } from './game/items';
import { PHARES } from './game/phares';
import { CHAPTERS } from './game/quests';
import { Controls } from './input/controls';
import { Renderer } from './render/renderer';
import { SaveStore, restore, snapshot } from './save/save';
import { h } from './ui/dom';
import { Hud } from './ui/hud';
import { initIcons } from './ui/icons';
import { Menu, Options, Tab } from './ui/menu';
import { endScreen, pauseScreen, setLoading, titleScreen } from './ui/screens';
import { B, BLOCKS } from './world/blocks';

type State = 'titre' | 'jeu' | 'menu' | 'pause' | 'fin';
const STEP = 1 / 60;
const params = new URLSearchParams(location.search);
const OPT_KEY = 'kevterra.options';

function safeStorage(): Storage | null {
  try { const s = window.localStorage; s.setItem('kevterra.test', '1'); s.removeItem('kevterra.test'); return s; } catch { return null; }
}
const storage = safeStorage();
const memory = new Map<string, string>();
const kv = storage ?? { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) };
const store = new SaveStore(kv);

function loadOptions(): Options {
  const def: Options = { radius: 0, sensitivity: 1, volume: 0.8, music: 0.5, autoJump: true };
  try { return { ...def, ...JSON.parse(kv.getItem(OPT_KEY) ?? '{}') }; } catch { return def; }
}

class App {
  state: State = 'titre';
  game: Game;
  renderer: Renderer;
  controls: Controls;
  hud = new Hud();
  menu: Menu;
  audio = new Audio();
  opts = loadOptions();
  bot: Bot | null = null;
  playSeconds = 0;
  private acc = 0;
  private last = performance.now();
  private time = 0;
  private saveTimer = 0;
  private stepTimer = 0;
  private overlay: HTMLElement | null = null;
  private loading = true;
  private titleAngle = 0;
  private camY = 0;
  private loadingFor = 0;

  constructor() {
    const canvas = document.getElementById('vue') as HTMLCanvasElement;
    const saved = store.read();
    this.game = new Game(saved?.data.seed ?? 2026);
    this.renderer = new Renderer(canvas, this.game, this.opts.radius || undefined, params.has('bot') || params.has('capture'));
    if (!this.opts.radius) this.opts.radius = this.renderer.quality.radius;
    initIcons(this.renderer.atlas);
    this.controls = new Controls(canvas, {
      onMenu: (n) => this.toggleMenu(n),
      isPlaying: () => this.state === 'jeu',
    });
    this.applyOptions(this.opts);
    this.menu = new Menu(this.game, this.opts, {
      onClose: () => this.resume(),
      onCraft: (r) => this.craft(r),
      onTravel: (i) => { if (this.game.travel(i)) { this.audio.play('phare'); this.resume(); } },
      onOptions: (o) => this.applyOptions(o),
      onQuit: () => this.quitToTitle(),
      sound: () => this.audio.play('clic'),
    });
    this.hud.onSlot = (i) => { this.controls.slot = i; };
    this.hud.root.classList.add('cache');
    document.body.append(this.hud.root, this.menu.root);
    window.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => this.onVisibility(document.hidden));
    window.addEventListener('pagehide', () => this.save());
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    this.showTitle();
    if (params.has('bot')) this.newGame(params.get('graine') ?? '42', true);
    requestAnimationFrame(() => this.loop());
    (window as unknown as { __kevterra: App }).__kevterra = this;
  }

  applyOptions(o: Options): void {
    this.opts = o;
    this.controls.sensitivity = o.sensitivity;
    this.audio.volume = o.volume;
    this.audio.music = o.music;
    this.audio.applyVolumes();
    this.game.autoJump = o.autoJump;
    if (o.radius && o.radius !== this.renderer.maxRadius) this.renderer.setRadius(o.radius);
    try { kv.setItem(OPT_KEY, JSON.stringify(o)); } catch { /* stockage plein ou interdit */ }
  }

  // ————— Écrans —————
  private setOverlay(el: HTMLElement | null): void {
    this.overlay?.remove();
    this.overlay = el;
    if (el) document.body.append(el);
  }

  showTitle(): void {
    this.state = 'titre';
    this.hud.root.classList.add('cache');
    this.controls.showTouch(false);
    this.controls.releasePointer();
    const saved = store.read();
    this.setOverlay(titleScreen(saved?.data ?? null, {
      onContinue: () => this.continueGame(),
      onNew: (s) => this.newGame(s),
      onOptions: () => { this.menu.show('options'); this.state = 'menu'; },
    }));
  }

  private startGame(g: Game): void {
    this.game = g;
    this.game.autoJump = this.opts.autoJump;
    this.renderer.setGame(g);
    this.renderer.cinematic = null;
    this.menu.setGame(g);
    this.controls.yaw = g.yaw;
    this.controls.pitch = g.pitch;
    this.controls.slot = g.selected;
    this.setOverlay(null);
    this.hud.root.classList.remove('cache');
    this.controls.showTouch(true);
    this.state = 'jeu';
    this.loading = true;
    setLoading('Génération du monde…');
  }

  newGame(seedText: string, bot = false): void {
    const seed = seedText.trim() ? seedFromText(seedText) : (Math.random() * 2 ** 31) >>> 0;
    this.playSeconds = 0;
    const g = new Game(seed);
    this.startGame(g);
    this.bot = bot ? new Bot(g) : null;
    this.hud.toast('Bienvenue, Faiseur. Ouvre le carnet (J) pour tes premiers objectifs.', 'good');
    this.save();
  }

  continueGame(): void {
    const s = store.read();
    if (!s) return this.newGame('');
    this.playSeconds = s.data.playSeconds;
    this.startGame(restore(s.data));
    if (s.fromBackup) this.hud.toast('Sauvegarde principale abîmée : la copie de secours a été chargée.', 'warn');
  }

  toggleMenu(name: 'sac' | 'carnet' | 'carte' | 'pause'): void {
    if (this.state === 'jeu') {
      this.controls.releasePointer();
      if (name === 'pause') { this.state = 'pause'; this.setOverlay(pauseScreen({ onResume: () => this.resume(), onMenu: (t) => this.openTab(t), onQuit: () => this.quitToTitle() })); }
      else this.openTab(name === 'sac' ? 'sac' : name);
      this.save();
    } else if (this.state === 'menu' || this.state === 'pause') {
      if (this.state === 'menu' && !this.overlay && this.hud.root.classList.contains('cache')) { this.menu.hide(); this.state = 'titre'; return; }
      this.resume();
    }
  }

  private openTab(t: Tab): void {
    this.setOverlay(null);
    this.state = 'menu';
    this.menu.show(t);
  }

  resume(): void {
    this.menu.hide();
    if (this.hud.root.classList.contains('cache')) { this.state = 'titre'; return; }
    this.setOverlay(null);
    this.state = 'jeu';
  }

  quitToTitle(): void {
    this.save();
    this.menu.hide();
    const g = this.game;
    this.renderer.setGame(new Game(g.seed));
    this.game = this.renderer.game;
    this.menu.setGame(this.game);
    this.bot = null;
    this.showTitle();
  }

  save(): void {
    if (this.state === 'titre' || this.hud.root.classList.contains('cache')) return;
    try { store.write(snapshot(this.game, this.playSeconds)); } catch (e) { console.warn('Sauvegarde impossible', e); }
  }

  craft(r: Recipe): void {
    if (this.game.craft(r)) this.audio.play('fabrique');
  }

  /** Onglet caché : on sauvegarde, on coupe le son et la boucle ne simule ni ne dessine plus. */
  hidden = false;
  onVisibility(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) { this.save(); this.audio.suspend(); }
    else { this.last = performance.now(); this.acc = 0; this.audio.resume(); }
  }

  // ————— Boucle —————
  loop(): void {
    const now = performance.now();
    if (this.hidden) {
      // Certains navigateurs continuent d'appeler requestAnimationFrame (cadre intégré, aperçu) : on ne fait rien.
      this.last = now;
      requestAnimationFrame(() => this.loop());
      return;
    }
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    const g = this.game;
    if (this.state === 'jeu' && !this.loading) {
      this.playSeconds += dt;
      const speed = this.bot ? Number(params.get('vitesse') ?? 1) : 1;
      this.acc += dt * speed;
      let steps = 0;
      // Mode bot : on simule au budget de temps CPU, indépendamment de la cadence
      // d'affichage (les machines de CI rendent parfois à 1–2 i/s en logiciel).
      if (this.bot) this.acc = Math.max(this.acc, STEP * 8 * speed);
      // Le rendu logiciel coûte cher : le bot garde l'essentiel de chaque image pour simuler.
      const budgetEnd = now + (this.bot ? 90 : 1e9);
      while (this.acc >= STEP && steps < 8 * speed && performance.now() < budgetEnd) {
        const input = this.bot ? this.bot.next() : this.controls.read();
        if (this.bot) { this.controls.yaw = input.yaw; this.controls.pitch = input.pitch; }
        g.tick(STEP, input);
        this.acc -= STEP;
        steps++;
      }
      if (this.acc > STEP * 4) this.acc = 0;
      this.handleEvents(g.drainEvents());
      this.footsteps(dt);
      this.saveTimer += dt;
      if (this.saveTimer > 30) { this.saveTimer = 0; this.save(); this.menu.captureMap(); }
    }
    if (this.state === 'titre' || (this.state === 'menu' && this.hud.root.classList.contains('cache'))) this.titleCamera(dt);
    const pending = this.renderer.frame(dt, this.time);
    if (this.loading) this.loadingFor += dt;
    if (this.loading && (pending <= Math.max(2, this.renderer.quality.radius * 2) || this.loadingFor > 6)) { this.loading = false; this.loadingFor = 0; setLoading(null); }
    if (this.state !== 'titre') this.hud.update(g, dt);
    this.audio.updateMusic(g.isNight());
    requestAnimationFrame(() => this.loop());
  }

  private titleCamera(dt: number): void {
    const s = this.game.world.gen.spawn;
    this.titleAngle += dt * 0.04;
    const r = 34;
    const x = s.x + Math.cos(this.titleAngle) * r, z = s.z + Math.sin(this.titleAngle) * r;
    // Reste au-dessus du relief (lissé pour éviter les sauts).
    const ground = Math.max(this.game.world.surfaceY(Math.floor(x), Math.floor(z), 64), s.y) + 14;
    this.camY = this.camY ? this.camY + (ground - this.camY) * Math.min(1, dt * 0.8) : ground;
    // Vise le point d'apparition.
    this.renderer.cinematic = { x, y: this.camY, z, yaw: Math.atan2(-(s.x - x), -(s.z - z)), pitch: -0.3 };
    this.game.time += dt * 6;
  }

  private footsteps(dt: number): void {
    const b = this.game.body;
    if (!b.onGround || Math.hypot(b.vx, b.vz) < 1) return;
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) { this.stepTimer = 0.38; this.audio.play('pas', 0.8 + Math.random() * 0.4); }
  }

  private handleEvents(evs: GameEvent[]): void {
    for (const e of evs) {
      switch (e.t) {
        case 'toast': this.hud.toast(e.text, e.tone); break;
        case 'break': this.renderer.fx.burst(e.x, e.y, e.z, e.block); this.audio.play('casse', BLOCKS[e.block].hardness > 3 ? 0.7 : 1.1); break;
        case 'place': this.audio.play('pose'); break;
        case 'hurt': this.hud.flashHurt(); this.audio.play('aie'); this.renderer.shake = 1; break;
        case 'death': this.hud.showBanner('Évanoui…', 'Tu te réveilles près du dernier phare allumé.', '#ff8a6a'); break;
        case 'quest': this.hud.toast(`✔ ${e.titre}`, 'good'); this.audio.play('quete'); break;
        case 'chapter': if (e.index < CHAPTERS.length) this.hud.showBanner(CHAPTERS[e.index].titre, 'Nouveau chapitre du carnet', '#ffd27a'); break;
        case 'phare': this.hud.showBanner(PHARES[e.index].nom, PHARES[e.index].faveur, PHARES[e.index].couleur); this.audio.play('phare'); this.save(); break;
        case 'brume': this.audio.play('brume'); break;
        case 'craft': this.hud.toast(`+ ${item(e.out).nom}`); break;
        case 'eat': this.audio.play('mange'); break;
        case 'chest':
          this.controls.releasePointer();
          this.state = 'menu';
          this.menu.chestKey = e.key;
          this.menu.show('coffre');
          break;
        case 'dawn': this.hud.toast('L’aube se lève, les brumes se dissipent.'); break;
        case 'lainard': this.renderer.fx.burst(e.x - 0.5, e.y + 0.6, e.z - 0.5, B.Laine); this.audio.play('bele', 0.9 + Math.random() * 0.3); break;
        case 'end': case 'finale': {
          const finale = e.t === 'finale';
          setTimeout(() => {
            this.controls.releasePointer();
            this.state = 'fin';
            this.setOverlay(endScreen(this.game, this.playSeconds, () => { this.setOverlay(null); this.state = 'jeu'; }, finale));
          }, 4500);
          break;
        }
      }
    }
  }
}

try {
  new App();
} catch (e) {
  setLoading(null);
  document.body.append(h('div', { class: 'ecran' }, h('div', { class: 'fenetre', style: 'padding:24px;text-align:center' },
    h('h2', { text: 'Impossible de lancer le jeu' }), h('p', { text: 'Ton navigateur doit prendre en charge WebGL.' }), h('code', { text: String(e) }))));
}
