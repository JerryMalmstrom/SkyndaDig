import { describe, expect, it, vi } from 'vitest';

// hud.ts importerar en CSS-fil, vilket bara fungerar i webbläsaren.
vi.mock('../src/ui/hud.css', () => ({}));

const { bubbleFor, formatTime } = await import('../src/ui/hud');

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
