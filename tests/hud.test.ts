import { describe, expect, it, vi } from 'vitest';

// hud.ts importerar en CSS-fil, vilket bara fungerar i webbläsaren.
vi.mock('../src/ui/hud.css', () => ({}));

const { bubbleFor, formatTime } = await import('../src/ui/hud');
const { computeScore } = await import('../src/sim/scoring');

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
