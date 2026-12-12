import type { ScoreResult } from '../sim/scoring';
import { onPress } from './press';
import './screens.css';
import type { SoundSwitch } from './sound';

export interface RoundResult {
  won: boolean;
  score: ScoreResult;
  best: number | null;
  newBest: boolean;
  tasksDone: number;
  tasksTotal: number;
  /** Rundans frö. Med ?seed= i adressen går samma runda att spela igen. */
  seed: number;
}

const MAX_STARS = 3;

function element(tag: string, className: string, text: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

/** Tre stjärnor: de tjänade är gula, resten grå. */
function stars(earned: number): HTMLElement {
  const row = element('div', 'result-stars', '');
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', `${earned} av ${MAX_STARS} stjärnor`);
  for (let i = 0; i < MAX_STARS; i++) {
    row.appendChild(element('span', i < earned ? 'is-earned' : '', '★'));
  }
  return row;
}

/** Resultatskärmen efter en runda: stjärnor, poängrader och "Spela igen". */
export class ResultScreen {
  private readonly root: HTMLElement;
  private readonly card: HTMLElement;
  private readonly body: HTMLElement;
  private readonly again: HTMLElement;
  private readonly seed: HTMLElement;

  constructor(parent: HTMLElement, onAgain: () => void, sound: SoundSwitch) {
    this.root = document.createElement('div');
    this.root.className = 'screen';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="screen-card">
        <div class="result-body"></div>
        <button class="screen-button" type="button">Spela igen</button>
        <button class="screen-link" type="button"></button>
        <p class="result-seed"></p>
      </div>
    `;
    parent.appendChild(this.root);
    this.card = this.root.querySelector('.screen-card')!;
    this.body = this.root.querySelector('.result-body')!;
    this.seed = this.root.querySelector('.result-seed')!;
    this.again = this.root.querySelector<HTMLElement>('.screen-button')!;
    onPress(this.again, onAgain);
    sound.attach(this.root.querySelector<HTMLElement>('.screen-link')!);
  }

  show(result: RoundResult): void {
    const nodes: HTMLElement[] = [];
    if (result.won) {
      nodes.push(element('h2', '', 'Du hann!'));
      nodes.push(stars(result.score.stars));
      const lines = document.createElement('ul');
      lines.className = 'result-lines';
      for (const line of result.score.lines) {
        const item = document.createElement('li');
        item.append(element('span', '', line.label), element('span', '', `+${line.points}`));
        lines.appendChild(item);
      }
      nodes.push(lines);
      nodes.push(element('p', 'result-total', `${result.score.points} poäng`));
      if (result.newBest) nodes.push(element('p', 'result-record', 'Nytt rekord!'));
    } else {
      nodes.push(element('h2', '', 'Bilen åkte utan dig!'));
      nodes.push(
        element('p', '', `Du hann med ${result.tasksDone} av ${result.tasksTotal} uppgifter. Försök igen!`),
      );
    }
    if (result.best !== null && !result.newBest) {
      nodes.push(element('p', 'screen-best', `Bästa poäng: ${result.best}`));
    }
    this.body.replaceChildren(...nodes);
    this.seed.textContent = `Runda nr ${result.seed}`;
    this.root.hidden = false;
    // Med fokus på knappen räcker Enter eller Mellanslag för en ny runda. Kortet börjar
    // överst: ryms det inte på en låg skärm ska rubriken och stjärnorna synas först.
    this.card.scrollTop = 0;
    this.again.focus({ preventScroll: true });
  }

  hide(): void {
    // Släpp fokus, så att Mellanslag under rundan inte når en knapp som inte syns.
    this.again.blur();
    this.root.hidden = true;
  }
}
