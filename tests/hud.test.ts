import { describe, expect, it, vi } from 'vitest';

// hud.ts importerar en CSS-fil, vilket bara fungerar i webbläsaren.
vi.mock('../src/ui/hud.css', () => ({}));
vi.mock('../src/ui/minigame.css', () => ({}));

const { bubbleFor, formatTime, promptMini } = await import('../src/ui/hud');
const { computeScore } = await import('../src/sim/scoring');
const { Game, findAction } = await import('../src/sim/game');
const { BOOTH_STATIONS, TRUNK } = await import('../src/sim/layout');

describe('formatTime', () => {
  it('visar minuter och sekunder', () => {
    expect(formatTime(90)).toBe('1:30');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(9)).toBe('0:09');
  });

  it('avrundar uppåt så att 0:00 bara visas när tiden är slut', () => {
    expect(formatTime(0.2)).toBe('0:01');
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(-1)).toBe('0:00');
  });
});

describe('klockan och poängen', () => {
  it.each([48.3, 30.0, 29.999, 0.2, 90, 61.5])('visar samma sekunder vid %f s kvar', (timeLeft) => {
    const [minutes, seconds] = formatTime(timeLeft).split(':').map(Number);
    const onClock = minutes * 60 + seconds;
    const score = computeScore({ won: true, timeLeft, usedTowel: false, slips: 1, parentCaught: 1 });
    expect(score.lines[0].label).toBe(`Tid kvar (${onClock} s)`);
    expect(score.points).toBe(onClock * 10);
  });

  it('visar jämna sekunder utan att hoppa upp ett steg av flyttalsbrus', () => {
    expect(formatTime(30 + 1e-12)).toBe('0:30');
  });
});

describe('bubbleFor', () => {
  it('visar vem som pratar', () => {
    expect(bubbleFor({ type: 'caught', by: 'parent', line: 'Har du druckit vatten?' })).toEqual({
      speaker: 'Förälder',
      text: 'Har du druckit vatten?',
    });
    expect(bubbleFor({ type: 'caught', by: 'chatty', line: 'Såg du mitt mål?!' })?.speaker).toBe(
      'Lagkamrat',
    );
  });

  it('visar kommentaren från ett tomt gömställe', () => {
    expect(bubbleFor({ type: 'searchedEmpty', line: 'Bara en gammal tejprulle.' })?.text).toBe(
      'Bara en gammal tejprulle.',
    );
  });

  it('visar ingen bubbla för händelser utan text', () => {
    expect(bubbleFor({ type: 'started' })).toBeNull();
    expect(bubbleFor({ type: 'taskDone', task: 'undress' })).toBeNull();
    expect(bubbleFor({ type: 'won' })).toBeNull();
  });
});

describe('promptMini: det handlingsrutan ska visa', () => {
  const HOLD = { moveX: 0, moveZ: 0, action: true };
  const IDLE = { moveX: 0, moveZ: 0, action: false };

  function game(): InstanceType<typeof Game> {
    const g = new Game();
    g.start(1);
    g.state.parent.schedule = [];
    g.state.chatty.schedule = [];
    g.state.puddles.puddles = [];
    return g;
  }

  it('utan något att göra visas inget moment', () => {
    const g = game();
    g.state.player.pos = { x: 0, z: 0 };
    expect(promptMini(g.state, findAction(g.state))).toEqual({ mini: null, active: false });
  });

  it('innan knappen hålls in visas momentet i sitt utgångsläge, som en förhandsvisning', () => {
    const g = game();
    g.update(1 / 60, IDLE);
    const shown = promptMini(g.state, findAction(g.state));
    expect(shown.active).toBe(false);
    expect(shown.mini).toMatchObject({ kind: 'alternate', axis: 'horizontal', count: 0, next: null });
  });

  it('när knappen hålls in visas spelets eget moment, inte en kopia', () => {
    const g = game();
    g.update(1 / 60, HOLD);
    g.update(1 / 60, { moveX: -1, moveZ: 0, action: true });
    const shown = promptMini(g.state, findAction(g.state));
    expect(shown.active).toBe(true);
    expect(shown.mini).toBe(g.state.action.mini);
    expect(shown.mini).toMatchObject({ count: 1, next: 'right' });
  });

  it('släpps knappen visas förhandsvisningen igen', () => {
    const g = game();
    g.update(1 / 60, HOLD);
    g.update(1 / 60, { moveX: -1, moveZ: 0, action: true });
    g.update(1 / 60, IDLE);
    expect(promptMini(g.state, findAction(g.state))).toMatchObject({
      active: false,
      mini: { count: 0, next: null },
    });
  });

  it('håll in-uppgifter har inget moment, varken före eller medan knappen hålls in', () => {
    const g = game();
    g.state.sock.found = false;
    g.state.sock.searched = g.state.sock.searched.map(() => false);
    g.state.player.pos = { x: -6.3, z: -3.6 };
    g.update(1 / 60, IDLE);
    expect(findAction(g.state)?.kind).toBe('search');
    expect(promptMini(g.state, findAction(g.state))).toEqual({ mini: null, active: false });
    g.update(1 / 60, HOLD);
    expect(promptMini(g.state, findAction(g.state))).toEqual({ mini: null, active: true });
  });

  it('förhandsvisningen av duschen rör inte båsets slump, så rundan blir densamma', () => {
    const play = (peek: boolean): number[] => {
      const g = game();
      g.state.tasks.undress = g.state.tasks.packTrunk = true;
      for (const booth of g.state.showers.booths) {
        booth.occupant = 'none';
        booth.busyLeft = 0;
        booth.takeIn = Infinity;
      }
      g.state.player.pos = { ...BOOTH_STATIONS[1] };
      const levels: number[] = [];
      for (let i = 0; i < 240; i++) {
        g.update(1 / 60, i < 60 ? IDLE : HOLD);
        if (peek) promptMini(g.state, findAction(g.state));
        const mini = g.state.action.mini;
        if (mini?.kind === 'balance') levels.push(mini.level);
      }
      return levels;
    };
    const seen = play(true);
    expect(seen.length).toBeGreaterThan(100);
    expect(seen).toEqual(play(false));
  });

  it('står spelaren vid trunken visas Pricka', () => {
    const g = game();
    g.state.tasks.undress = true;
    g.state.player.pos = { ...TRUNK };
    g.update(1 / 60, IDLE);
    expect(promptMini(g.state, findAction(g.state)).mini).toMatchObject({ kind: 'timing', hits: 0 });
  });
});
