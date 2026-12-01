/** Point d'entrée navigateur : écrans, boucle de jeu à pas fixe, sauvegarde automatique. */
import '@fontsource/lilita-one/400.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import './ui/style.css';
import { Audio } from './audio/audio';
import { Bot } from './bot/bot';
import { seedFromText } from './core/rng';
import { handleEvents } from './app/events';
import { loadOptions, saveOptions, store } from './app/storage';
import { Recipe } from './game/crafting';
import { Game } from './game/game';
import { Controls } from './input/controls';
import { Renderer } from './render/renderer';
import { restore, snapshot } from './save/save';
import { h } from './ui/dom';
import { Hud } from './ui/hud';
import { Coach } from './ui/coach';
import { guideJustDone, guideStep } from './game/guide';
import { Dir, activerFocus, deplacerFocus, reglerCurseur } from './ui/focusnav';
import { initIcons } from './ui/icons';
import { setLoading, setLoadingProgress } from './ui/loading';
import { Menu, Options, Tab } from './ui/menu';
import { pauseScreen, titleScreen } from './ui/screens';
import { initNatif } from './native/natif';

type State = 'titre' | 'jeu' | 'menu' | 'pause' | 'fin';
const STEP = 1 / 60;
const params = new URLSearchParams(location.search);
/** Texte de l'écran de chargement (démarrage et nouveau monde). */
const LOADING_TEXT = 'Génération du monde…';

class App {
  state: State = 'titre';
  game: Game;
  renderer: Renderer;
  controls: Controls;
  hud = new Hud();
  coach = new Coach();
  /** Secondes de joystick poussé depuis l'entrée dans le monde (premier geste guidé). */
  private guidePush = 0;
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
    setLoading(LOADING_TEXT);
    const canvas = document.getElementById('vue') as HTMLCanvasElement;
    const saved = store.read();
    // Un monde où le premier geste est déjà fait : l'appareil connaît le jeu, la main ne revient pas.
    if (saved?.data.guide && !this.opts.guide) { this.opts.guide = true; saveOptions(this.opts); }
    this.game = new Game(saved?.data.seed ?? 2026);
    this.renderer = new Renderer(canvas, this.game, this.opts.radius || undefined, params.has('bot') || params.has('capture'));
    if (!this.opts.radius) this.opts.radius = this.renderer.quality.radius;
    initIcons(this.renderer.atlas);
    this.controls = new Controls(canvas, {
      onMenu: (n) => this.toggleMenu(n),
      isPlaying: () => this.state === 'jeu',
      onNav: (d, src) => this.nav(d, src),
      onActivate: () => { const r = this.navRoot(); if (r) activerFocus(r); },
      onTab: (d) => { if (this.menu.open) this.menu.nextTab(d); },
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
    document.body.append(this.hud.root, this.coach.root, this.menu.root);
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
    this.initAppli();
  }

  /** Appli Android : bouton retour (comme Échap) et passage en arrière-plan. */
  private initAppli(): void {
    initNatif({
      etatRetour: () => this.state,
      retour: (a) => {
        if (a === 'fin') { this.setOverlay(null); this.state = 'jeu'; }
        else this.toggleMenu('pause');
      },
      // La WebView ne prévient pas toujours la page (visibilitychange) : on applique la même chose
      // qu'un onglet caché (sauvegarde, son coupé, boucle figée), et la pause attend au retour.
      veille: (active) => {
        if (active && this.state === 'jeu') this.toggleMenu('pause');
        this.onVisibility(active);
      },
    });
  }

  applyOptions(o: Options): void {
    this.opts = o;
    this.controls.sensitivity = o.sensitivity;
    this.audio.volume = o.volume;
    this.audio.music = o.music;
    this.audio.applyVolumes();
    this.game.autoJump = o.autoJump;
    if (o.radius && o.radius !== this.renderer.maxRadius) this.renderer.setRadius(o.radius);
    saveOptions(o);
  }

  // ————— Écrans —————
  setOverlay(el: HTMLElement | null): void {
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
    this.guidePush = 0;
    setLoading(LOADING_TEXT);
  }

  newGame(seedText: string, bot = false): void {
    const seed = seedText.trim() ? seedFromText(seedText) : (Math.random() * 2 ** 31) >>> 0;
    this.playSeconds = 0;
    const g = new Game(seed);
    this.startGame(g);
    this.bot = bot ? new Bot(g) : null;
    g.guideDone = this.opts.guide || bot;
    // Nouveau joueur : la main fantôme d'abord, le mot de bienvenue après les premiers pas.
    if (g.guideDone) this.welcome();
    this.save();
  }

  private welcome(): void {
    this.hud.toast(this.controls.touch
      ? 'Bienvenue, Faiseur ! Tes objectifs sont en haut ; le carnet est dans ☰.'
      : 'Bienvenue, Faiseur. Ouvre le carnet (J) pour tes premiers objectifs.', 'good');
  }

  /** Premier geste guidé : main fantôme jusqu'aux premiers pas, puis plus jamais. */
  private guide(dt: number): void {
    const g = this.game;
    const playing = this.state === 'jeu' && !this.loading && !this.bot;
    if (playing && this.controls.moving) this.guidePush += dt;
    this.coach.update(playing ? guideStep(g, this.guidePush) : null, this.controls.touch);
    if (!playing || !guideJustDone(g, this.guidePush)) return;
    g.guideDone = true;
    this.opts.guide = true;
    saveOptions(this.opts);
    this.save();
    this.welcome();
  }

  continueGame(): void {
    const s = store.read();
    if (!s) return this.newGame('');
    this.playSeconds = s.data.playSeconds;
    this.startGame(restore(s.data));
    if (s.fromBackup) this.hud.toast('Sauvegarde principale abîmée : la copie de secours a été chargée.', 'warn');
  }

  /** Fenêtre qui a la main (menu, pause, titre, fin), où se déplace le focus. */
  private navRoot(): HTMLElement | null {
    return this.menu.open ? this.menu.root : this.overlay;
  }

  private nav(d: Dir, src: 'clavier' | 'manette'): boolean {
    const root = this.navRoot();
    if (!root) return false;
    const el = document.activeElement;
    // Clavier : gauche/droite gardent leur rôle natif dans un champ de texte ou sur un curseur.
    if (el instanceof HTMLInputElement && (d === 'gauche' || d === 'droite') && root.contains(el)) {
      if (src === 'manette') return reglerCurseur(d);
      if (el.type === 'range' || el.type === 'text') return false;
    }
    return deplacerFocus(root, d);
  }

  toggleMenu(name: 'sac' | 'carnet' | 'carte' | 'pause'): void {
    if (this.state === 'fin') {
      // Échap, B ou Start sur le bilan de fin : retour au monde, comme « Continuer à bâtir ».
      if (name === 'pause') { this.setOverlay(null); this.state = 'jeu'; }
      return;
    }
    if (this.state === 'jeu') {
      this.controls.releasePointer();
      if (name === 'pause') {
        this.state = 'pause';
        this.setOverlay(pauseScreen({ onResume: () => this.resume(), onMenu: (t) => this.openTab(t), onQuit: () => this.quitToTitle() }));
        this.overlay?.querySelector('button')?.focus(); // clavier : « Reprendre » d'emblée
      }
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
    if (!this.loading || this.state !== 'jeu') this.controls.poll(dt);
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
      handleEvents(this, g.drainEvents());
      this.footsteps(dt);
      this.saveTimer += dt;
      if (this.saveTimer > 30) { this.saveTimer = 0; this.save(); this.menu.captureMap(); }
    }
    if (this.state === 'titre' || (this.state === 'menu' && this.hud.root.classList.contains('cache'))) this.titleCamera(dt);
    const pending = this.renderer.frame(dt, this.time);
    if (this.loading) this.updateLoading(dt, pending);
    if (this.state !== 'titre') this.hud.update(g, dt);
    this.guide(dt);
    this.audio.updateMusic(g.isNight());
    requestAnimationFrame(() => this.loop());
  }

  /** Barre de chargement : fini quand le voisinage est construit (ou au bout de 6 s sur machine lente). */
  private updateLoading(dt: number, pending: number): void {
    this.loadingFor += dt;
    const left = Math.max(0, pending - this.loadingSlack());
    const target = Math.max(1, this.renderer.chunks.target - this.loadingSlack());
    setLoadingProgress(Math.max(1 - left / target, this.loadingFor / 6));
    if (left === 0 || this.loadingFor > 6) { this.loading = false; this.loadingFor = 0; setLoadingProgress(1); setLoading(null); }
  }

  /** Tronçons lointains qu'on laisse se construire après l'écran de chargement. */
  private loadingSlack(): number { return Math.max(2, this.renderer.quality.radius * 2); }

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
}

try {
  new App();
} catch (e) {
  setLoading(null);
  document.body.append(h('div', { class: 'ecran' }, h('div', { class: 'fenetre', style: 'padding:24px;text-align:center' },
    h('h2', { text: 'Impossible de lancer le jeu' }), h('p', { text: 'Ton navigateur doit prendre en charge WebGL.' }), h('code', { text: String(e) }))));
}
