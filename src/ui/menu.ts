import { CONFIG } from '../config';
import './screens.css';

export interface MenuOptions {
  touch: boolean;
  onStart(): void;
  onToggleSound(enabled: boolean): void;
}

/** Startmenyn: titel, kort förklaring, styrning, rekord och ljudknapp. */
export class Menu {
  private readonly root: HTMLElement;
  private readonly best: HTMLElement;
  private soundOn = true;

  constructor(parent: HTMLElement, options: MenuOptions) {
    const controls = options.touch
      ? `<li>Styr med spaken till vänster</li>
         <li>Dra spaken lite grann för att gå försiktigt över vattenpölar</li>
         <li>Håll in knappen till höger för att göra saker</li>`
      : `<li><b>WASD</b> eller <b>piltangenter</b>: spring</li>
         <li><b>Shift</b>: gå försiktigt över vattenpölar</li>
         <li>Håll in <b>mellanslag</b> för att göra saker</li>`;

    this.root = document.createElement('div');
    this.root.className = 'screen';
    this.root.innerHTML = `
      <div class="screen-card">
        <h1>Skynda dig!</h1>
        <p>Träningen är slut och bilen går om ${CONFIG.roundSeconds} sekunder.
        Byt om, duscha och hinn ut i tid!</p>
        <ul class="screen-help">
          ${controls}
          <li>Göm dig i duschdelen eller i hörnet när det knackar på dörren</li>
        </ul>
        <p class="screen-best" hidden></p>
        <button class="screen-button" type="button">Spela</button>
        <button class="screen-link" type="button">Ljud: på</button>
      </div>
    `;
    parent.appendChild(this.root);

    this.best = this.root.querySelector('.screen-best')!;
    this.root.querySelector('.screen-button')!.addEventListener('click', () => options.onStart());

    const sound = this.root.querySelector<HTMLElement>('.screen-link')!;
    sound.addEventListener('click', () => {
      this.soundOn = !this.soundOn;
      sound.textContent = `Ljud: ${this.soundOn ? 'på' : 'av'}`;
      options.onToggleSound(this.soundOn);
    });
  }

  show(best: number | null): void {
    this.best.hidden = best === null;
    if (best !== null) this.best.textContent = `Bästa poäng: ${best}`;
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
