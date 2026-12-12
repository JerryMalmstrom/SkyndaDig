import { CONFIG } from '../config';

export type TaskId =
  | 'undress'
  | 'packTrunk'
  | 'towel'
  | 'shower'
  | 'dry'
  | 'dress'
  | 'grabBag'
  | 'exit';

/** Ordningen som uppgifterna visas i checklistan. */
export const TASK_ORDER: readonly TaskId[] = [
  'undress',
  'packTrunk',
  'towel',
  'shower',
  'dry',
  'dress',
  'grabBag',
  'exit',
];

/** Allt utom handduken måste göras för att vinna. */
export const REQUIRED_TASKS: readonly TaskId[] = TASK_ORDER.filter((task) => task !== 'towel');

export const TASK_LABELS: Record<TaskId, string> = {
  undress: 'Ta av utrustningen',
  packTrunk: 'Packa trunken',
  towel: 'Hämta handduken',
  shower: 'Duscha',
  dry: 'Torka dig',
  dress: 'Klä på dig',
  grabBag: 'Ta väska och klubba',
  exit: 'Spring ut!',
};

export type TaskState = Record<TaskId, boolean>;

export type Outfit = 'gear' | 'baseLayer' | 'towel' | 'clothes';

export function createTasks(): TaskState {
  return {
    undress: false,
    packTrunk: false,
    towel: false,
    shower: false,
    dry: false,
    dress: false,
    grabBag: false,
    exit: false,
  };
}

export function canStartTask(task: TaskId, t: TaskState, sockFound: boolean): boolean {
  if (t[task]) return false;
  switch (task) {
    case 'undress':
      return true;
    case 'packTrunk':
      return t.undress;
    case 'towel':
      return !t.shower;
    case 'shower':
      return t.packTrunk;
    case 'dry':
      return t.shower;
    case 'dress':
      return t.dry && sockFound;
    case 'grabBag':
      return t.dress;
    case 'exit':
      return t.grabBag;
  }
}

export function taskDuration(task: TaskId, t: TaskState): number {
  switch (task) {
    case 'undress':
      return CONFIG.tasks.undress;
    case 'packTrunk':
      return CONFIG.tasks.packTrunk;
    case 'towel':
      return CONFIG.tasks.towel;
    case 'shower':
      return CONFIG.tasks.shower;
    case 'dry':
      return t.towel ? CONFIG.tasks.dryWithTowel : CONFIG.tasks.dryWithoutTowel;
    case 'dress':
      return CONFIG.tasks.dress;
    case 'grabBag':
      return CONFIG.tasks.grabBag;
    case 'exit':
      return 0;
  }
}

export function nextRequiredTask(t: TaskState): TaskId | null {
  return REQUIRED_TASKS.find((task) => !t[task]) ?? null;
}

export function outfitOf(t: TaskState): Outfit {
  if (!t.undress) return 'gear';
  if (t.dress) return 'clothes';
  if (t.shower && t.towel) return 'towel';
  return 'baseLayer';
}
