import { onPress } from './press';
import './screens.css';
import type { SoundSwitch } from './sound';

export interface MenuOptions {
  /** Visa hjälpen för pekskärm (spak och knapp). */
  touchHelp: boolean;
  /** Visa hjälpen för tangentbord. På en dator med pekskärm visas båda. */
  keyboardHelp: boolean;
  /** Rundans längd i sekunder, till texten om när bilen går. */
  roundSeconds: number;
  sound: SoundSwitch;
  onStart(): void;
}

const KEYBOARD_HELP = `<li><b>WASD</b> eller <b>piltangenter</b>: spring</li>
         <li><b>Shift</b>: gå försiktigt över vattenpölar</li>
         <li>Håll in <b>mellanslag</b> och följ pilarna för att göra saker</li>`;

const TOUCH_HELP = `<li>Styr med spaken till vänster</li>
         <li>Dra spaken lite grann för att gå försiktigt över vattenpölar</li>
         <li>Håll in knappen <b>GÖR</b> och följ pilarna med spaken för att göra saker</li>`;

/** Startmenyn: titel, kort förklaring, styrning, rekord och ljudknapp. */
export class Menu {
  private readonly root: HTMLElement;
  private readonly best: HTMLElement;
  private readonly play: HTMLElement;

  constructor(parent: HTMLElement, options: MenuOptions) {
    const controls =
      (options.keyboardHelp ? KEYBOARD_HELP : '') + (options.touchHelp ? TOUCH_HELP : '');

    this.root = document.createElement('div');
    this.root.className = 'screen';
    this.root.innerHTML = `
      <div class="screen-card">
        <h1>Skynda dig!</h1>
        <p>Träningen är slut och bilen går om ${options.roundSeconds} sekunder.
        Byt om, duscha och hinn ut i tid!</p>
        <ul class="screen-help">
          ${controls}
          <li>Göm dig i duschdelen eller i hörnet när det knackar på dörren</li>
        </ul>
        <p class="screen-best" hidden></p>
        <button class="screen-button" type="button">Spela</button>
        <button class="screen-link" type="button"></button>
      </div>
    `;
    parent.appendChild(this.root);

    this.best = this.root.querySelector('.screen-best')!;
    this.play = this.root.querySelector<HTMLElement>('.screen-button')!;
    onPress(this.play, () => options.onStart());
    options.sound.attach(this.root.querySelector<HTMLElement>('.screen-link')!);
  }

  show(best: number | null): void {
    this.best.hidden = best === null;
    if (best !== null) this.best.textContent = `Bästa poäng: ${best}`;
    this.root.hidden = false;
    // Med fokus på knappen räcker Enter eller Mellanslag för att börja. Kortet rullas inte:
    // ryms det inte på en låg skärm ska rubriken synas först.
    this.play.focus({ preventScroll: true });
  }

  hide(): void {
    // Släpp fokus, så att Mellanslag under rundan inte når en knapp som inte syns.
    this.play.blur();
    this.root.hidden = true;
  }
}
