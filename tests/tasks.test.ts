import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import {
  canStartTask,
  createTasks,
  nextRequiredTask,
  outfitOf,
  REQUIRED_TASKS,
  TASK_LABELS,
  TASK_ORDER,
  taskDuration,
} from '../src/sim/tasks';

describe('tasks', () => {
  it('börjar med att bara utrustningen och handduken går att göra', () => {
    const t = createTasks();
    const startable = TASK_ORDER.filter((task) => canStartTask(task, t, true));
    expect(startable).toEqual(['undress', 'towel']);
  });

  it('kräver rätt ordning', () => {
    const t = createTasks();
    expect(canStartTask('packTrunk', t, true)).toBe(false);
    t.undress = true;
    expect(canStartTask('packTrunk', t, true)).toBe(true);
    expect(canStartTask('shower', t, true)).toBe(false);
    t.packTrunk = true;
    expect(canStartTask('shower', t, true)).toBe(true);
    expect(canStartTask('dry', t, true)).toBe(false);
    t.shower = true;
    expect(canStartTask('dry', t, true)).toBe(true);
    t.dry = true;
    expect(canStartTask('dress', t, true)).toBe(true);
    t.dress = true;
    expect(canStartTask('grabBag', t, true)).toBe(true);
    expect(canStartTask('exit', t, true)).toBe(false);
    t.grabBag = true;
    expect(canStartTask('exit', t, true)).toBe(true);
  });

  it('en klar uppgift går inte att göra om', () => {
    const t = createTasks();
    t.undress = true;
    expect(canStartTask('undress', t, true)).toBe(false);
  });

  it('handduken är frivillig men måste hämtas före duschen', () => {
    const t = createTasks();
    t.undress = true;
    t.packTrunk = true;
    expect(canStartTask('shower', t, true)).toBe(true);
    t.shower = true;
    expect(canStartTask('towel', t, true)).toBe(false);
  });

  it('det går inte att klä på sig utan båda strumporna', () => {
    const t = createTasks();
    t.undress = t.packTrunk = t.shower = t.dry = true;
    expect(canStartTask('dress', t, false)).toBe(false);
    expect(canStartTask('dress', t, true)).toBe(true);
  });

  it('att torka sig går fortare med handduk', () => {
    const t = createTasks();
    expect(taskDuration('dry', t)).toBe(CONFIG.tasks.dryWithoutTowel);
    t.towel = true;
    expect(taskDuration('dry', t)).toBe(CONFIG.tasks.dryWithTowel);
  });

  it('nextRequiredTask hoppar över handduken', () => {
    const t = createTasks();
    expect(nextRequiredTask(t)).toBe('undress');
    t.undress = true;
    t.packTrunk = true;
    expect(nextRequiredTask(t)).toBe('shower');
    for (const task of REQUIRED_TASKS) t[task] = true;
    expect(nextRequiredTask(t)).toBeNull();
  });

  it('klädseln följer uppgifterna', () => {
    const t = createTasks();
    expect(outfitOf(t)).toBe('gear');
    t.undress = true;
    expect(outfitOf(t)).toBe('baseLayer');
    t.shower = true;
    expect(outfitOf(t)).toBe('baseLayer');
    t.towel = true;
    expect(outfitOf(t)).toBe('towel');
    t.dress = true;
    expect(outfitOf(t)).toBe('clothes');
  });

  it('alla uppgifter har en svensk etikett', () => {
    for (const task of TASK_ORDER) expect(TASK_LABELS[task].length).toBeGreaterThan(0);
  });
});
