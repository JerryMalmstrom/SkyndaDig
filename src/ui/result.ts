import type { ScoreResult } from '../sim/scoring';
import './screens.css';

export interface RoundResult {
  won: boolean;
  score: ScoreResult;
  best: number | null;
  newBest: boolean;
  tasksDone: number;
  tasksTotal: number;
}

function element(tag: string, className: string, text: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

/** Resultatskärmen efter en runda: stjärnor, poängrader och "Spela igen". */
export class ResultScreen {
  private readonly root: HTMLElement;
  private readonly body: HTMLElement;

  constructor(parent: HTMLElement, onAgain: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'screen';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="screen-card">
        <div class="result-body"></div>
        <button class="screen-button" type="button">Spela igen</button>
      </div>
    `;
    parent.appendChild(this.root);
    this.body = this.root.querySelector('.result-body')!;
    this.root.querySelector('.screen-button')!.addEventListener('click', onAgain);
  }

  show(result: RoundResult): void {
    const nodes: HTMLElement[] = [];
    if (result.won) {
      nodes.push(element('h2', '', 'Du hann!'));
      nodes.push(
        element('div', 'result-stars', '★'.repeat(result.score.stars) + '☆'.repeat(3 - result.score.stars)),
      );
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
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
