/** Traduction des évènements de la simulation en sons, effets, bannières et écrans. */
import { Audio } from '../audio/audio';
import { Game, GameEvent } from '../game/game';
import { item } from '../game/items';
import { PHARES } from '../game/phares';
import { faintLine, winTitle } from '../game/praise';
import { CHAPTERS } from '../game/quests';
import { Controls } from '../input/controls';
import { Renderer } from '../render/renderer';
import { Hud } from '../ui/hud';
import { Menu } from '../ui/menu';
import { endScreen } from '../ui/screens';
import { B, BLOCKS } from '../world/blocks';

/** Ce dont les évènements ont besoin de l'application. */
export interface EventHost {
  state: string;
  readonly game: Game;
  readonly hud: Hud;
  readonly renderer: Renderer;
  readonly audio: Audio;
  readonly controls: Controls;
  readonly menu: Menu;
  readonly playSeconds: number;
  save(): void;
  setOverlay(el: HTMLElement | null): void;
}

export function handleEvents(app: EventHost, evs: GameEvent[]): void {
  const { hud, audio, renderer } = app;
  for (const e of evs) {
    switch (e.t) {
      case 'toast': hud.toast(e.text, e.tone); break;
      case 'break': renderer.fx.burst(e.x, e.y, e.z, e.block); audio.play('casse', BLOCKS[e.block].hardness > 3 ? 0.7 : 1.1); break;
      case 'place': audio.play('pose'); break;
      case 'hurt': hud.flashHurt(); audio.play('aie'); renderer.shake = 1; break;
      case 'death': { const f = faintLine(e.cause); hud.showBanner(f.titre, f.pourquoi, '#ff8a6a'); break; }
      case 'quest': hud.toast(`✔ ${e.titre}`, 'good'); audio.play('quete'); break;
      case 'chapter': if (e.index < CHAPTERS.length) hud.showBanner(CHAPTERS[e.index].titre, `${winTitle(app.game.seed, e.index)} · Nouveau chapitre du carnet`, '#ffd27a'); break;
      case 'phare': hud.showBanner(PHARES[e.index].nom, PHARES[e.index].faveur, PHARES[e.index].couleur); audio.play('phare'); app.save(); break;
      case 'brume': audio.play('brume'); break;
      case 'craft': hud.toast(`+ ${item(e.out).nom}`); break;
      case 'eat': audio.play('mange'); break;
      case 'chest':
        app.controls.releasePointer();
        app.state = 'menu';
        app.menu.chestKey = e.key;
        app.menu.show('coffre');
        break;
      case 'dawn': hud.toast('L’aube se lève, les brumes se dissipent.'); break;
      case 'lainard': renderer.fx.burst(e.x - 0.5, e.y + 0.6, e.z - 0.5, B.Laine); audio.play('bele', 0.9 + Math.random() * 0.3); break;
      case 'end': case 'finale': {
        const finale = e.t === 'finale';
        const g = app.game;
        setTimeout(() => {
          // Entre-temps, le joueur a pu revenir au titre ou changer de monde : pas de bilan hors de la partie.
          if (app.game !== g || app.state === 'titre') return;
          app.controls.releasePointer();
          app.menu.hide();
          app.state = 'fin';
          const ecran = endScreen(app.game, app.playSeconds, () => { app.setOverlay(null); app.state = 'jeu'; }, finale);
          app.setOverlay(ecran);
          ecran.querySelector<HTMLElement>('.btn')?.focus(); // clavier et manette : « Continuer à bâtir » d'emblée
        }, 4500);
        break;
      }
    }
  }
}
