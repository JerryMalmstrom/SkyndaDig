import { onPress, type PressTarget } from './press';

/** Det lilla av en knapp som ljudväljaren behöver. Går att testa utan webbläsare. */
export interface SoundButton extends PressTarget {
  textContent: string | null;
}

/**
 * Ljud av/på. Menyn och resultatskärmen har var sin knapp som delar samma läge,
 * så att texten alltid stämmer på båda ställena.
 */
export class SoundSwitch {
  private on = true;
  private readonly buttons: SoundButton[] = [];

  constructor(private readonly onChange: (enabled: boolean) => void) {}

  get enabled(): boolean {
    return this.on;
  }

  attach(button: SoundButton): void {
    this.buttons.push(button);
    button.textContent = this.label();
    // onPress, inte bara click: knappen ska gå att trycka på med ett andra finger medan en
    // tumme ligger kvar på spaken, precis som "Spela igen".
    onPress(button, () => this.toggle());
  }

  private toggle(): void {
    this.on = !this.on;
    for (const button of this.buttons) button.textContent = this.label();
    this.onChange(this.on);
  }

  private label(): string {
    return `Ljud: ${this.on ? 'på' : 'av'}`;
  }
}
