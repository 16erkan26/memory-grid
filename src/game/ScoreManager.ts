import type { Session } from './GameState';

/**
 * Scoring rules:
 *  - each correct pick:   10 + 2 × (level − 1)
 *  - level clear bonus:   25 × level
 *  - streak bonus:        +5 for every 10 consecutive correct picks
 */
export class ScoreManager {
  static pickPoints(level: number): number {
    return 10 + 2 * (level - 1);
  }

  static levelBonus(level: number): number {
    return 25 * level;
  }

  /** Applies a correct pick and returns the points awarded. */
  static correct(s: Session): number {
    s.correct++;
    s.streak++;
    if (s.streak > s.bestStreak) s.bestStreak = s.streak;
    let pts = ScoreManager.pickPoints(s.level);
    if (s.streak % 10 === 0) pts += 5;
    s.score += pts;
    return pts;
  }

  static wrong(s: Session): void {
    s.wrong++;
    s.streak = 0;
  }

  static levelComplete(s: Session): number {
    const bonus = ScoreManager.levelBonus(s.level);
    s.score += bonus;
    return bonus;
  }
}
