import { describe, expect, it } from 'vitest';
import { itemFingerprint } from '../src/engine/exposures';
import { CHALLENGE_FLOOR, CHALLENGE_START, MOCK_DOMAINS, levelLabel, mockTotal, newMockRun, nextMockStep, scoreMock } from '../src/engine/mock';
import type { MockSubject } from '../src/engine/mock';
import { emptyState, recordAttempt } from '../src/engine/progress';
import type { AppState } from '../src/engine/progress';

/** Plays a challenge mock the way App.tsx does, recording each answer so later runs know what was asked. */
function playChallenge(start: AppState, subject: MockSubject, seed: number, correct: (i: number) => boolean) {
  let state = start;
  const run = newMockRun(subject, CHALLENGE_START, seed, CHALLENGE_FLOOR);
  for (let i = 0; i < mockTotal(subject); i++) {
    const step = nextMockStep(state, run)!;
    const fingerprint = itemFingerprint(step.item);
    const ok = correct(i);
    run.answers.push({ strand: step.strand, skill: step.skill.id, itemId: step.item.id, fingerprint, repeated: step.repeated, level: step.level, target: step.target, correct: ok, ts: seed + i });
    state = recordAttempt(state, { itemId: step.item.id, fingerprint, repeated: step.repeated, skill: step.skill.id, d: step.item.difficulty, correct: ok, ts: seed + i, mode: 'mock' });
  }
  return { state, run, result: scoreMock(run) };
}

describe('challenge mock (Grade 1 and up)', () => {
  it.each([
    ['a strong reader', (i: number) => i % 7 !== 3],
    ['a reader who misses half', (i: number) => i % 2 === 0],
  ])('reading for %s: every question is Grade 1 or harder, across every domain', (_, correct) => {
    const { run, result } = playChallenge(emptyState(), 'reading', 1000, correct);
    const levels = run.answers.map((a) => a.level);
    console.log(`${_}: levels ${levels.map((l) => levelLabel(l).replace('Grade ', 'G').replace(' or above', '+')).join(', ')}`);
    expect(Math.min(...run.answers.map((a) => a.target!))).toBeGreaterThanOrEqual(CHALLENGE_FLOOR);
    expect(levels.filter((l) => l >= CHALLENGE_FLOOR).length / levels.length).toBeGreaterThan(0.9);
    for (const d of MOCK_DOMAINS.reading) expect(run.answers.filter((a) => a.strand === d.strand).length, d.strand).toBe(6);
    expect(result.challenge).toBe(true);
  });

  it('three challenge reading mocks in a row ask mostly different questions', () => {
    let state = emptyState();
    const seen: string[][] = [];
    for (const seed of [1000, 2000, 3000]) {
      const out = playChallenge(state, 'reading', seed, (i) => i % 5 !== 2);
      state = out.state;
      seen.push(out.run.answers.map((a) => a.fingerprint!));
    }
    const first = new Set(seen[0]);
    const overlap2 = seen[1].filter((f) => first.has(f)).length;
    const overlap3 = seen[2].filter((f) => first.has(f) || seen[1].includes(f)).length;
    console.log(`repeats from earlier runs: run 2 ${overlap2}/36, run 3 ${overlap3}/36`);
    expect(overlap2).toBeLessThanOrEqual(4);
    expect(overlap3).toBeLessThanOrEqual(8);
  });
});
