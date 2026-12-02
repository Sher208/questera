import type { AdventureStop, Challenge, ExperienceDraft } from './experience.js';
import type { ChallengeState } from './progression.js';

export type RunChallengeLink = Pick<Challenge, 'id' | 'title' | 'optional'> & {
  status: Exclude<ChallengeState, 'LOCKED' | 'EXCLUDED'>;
};

export type RevealedStop = AdventureStop & {
  number: number;
  completed: boolean;
  challenges: RunChallengeLink[];
  unlockedByYou: boolean;
};

export function revealedRoute(
  draft: ExperienceDraft,
  states: ReadonlyMap<string, ChallengeState>,
  unlockedByYou: (challengeId: string) => boolean = () => false,
): RevealedStop[] {
  if (draft.format !== 'MAP_ADVENTURE') return [];
  const revealed: RevealedStop[] = [];
  let lastRequired: Challenge | undefined;
  for (const stop of draft.stops) {
    const items = draft.challenges.filter(item => item.stopId === stop.id);
    const required = items.filter(item => !item.optional);
    const completed = required.length > 0 && required.every(item => states.get(item.id) === 'COMPLETED');
    revealed.push({
      ...stop,
      number: revealed.length + 1,
      completed,
      unlockedByYou: lastRequired !== undefined && unlockedByYou(lastRequired.id),
      challenges: items.flatMap(({ id, title, optional }) => {
        const status = states.get(id);
        return status && status !== 'LOCKED' && status !== 'EXCLUDED' ? [{ id, title, optional, status }] : [];
      }),
    });
    if (!completed) break;
    lastRequired = required.at(-1);
  }
  return revealed;
}

type RunSummary = {
  title: string;
  total: number;
  sessionId: string | null;
  format: ExperienceDraft['format'];
};

type RunSnapshot = RunSummary & {
  cancelled: false;
  verified: number;
  challenges: RunChallengeLink[];
  revealedStops: RevealedStop[];
  canFinish: boolean;
  closed: boolean;
};

type RunClue = Pick<Challenge, 'id' | 'title' | 'instructions' | 'type' | 'optional' | 'options' | 'stopId'> & {
  evidence: { id: string; title: string; completed: boolean }[];
  evidenceMode: Challenge['verification']['mode'];
  evidenceCount: number;
};

export type RunProgress =
  | (RunSummary & { cancelled: true })
  | (RunSnapshot & { completed: true; challenge: null })
  | (RunSnapshot & { completed: false; challenge: null })
  | (RunSnapshot & {
    completed: false;
    challenge: RunClue;
    pendingAttemptId: string | null;
    reviewExpired: boolean;
    rejectionFeedback: string | null;
    rejectedAttemptId: string | null;
    incorrectAnswer: boolean;
    attempts: { used: number; remaining: number | null; exhausted: boolean; retryAt: string | null; retryBlocked: boolean };
    hints: { total: number; revealed: string[] };
  });
