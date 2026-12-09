import type { Session } from './GameState';

/**
 * Scoring rules (unchanged for Classic):
 *  - each correct pick:   (10 + 2 × (level − 1)) × mode multiplier
 *  - level clear bonus:   25 × level
 *  - streak bonus:        +5 for every 10 consecutive correct picks
 *  - Timed mode:          +10 points for every second left on the clock
 */
export class ScoreManager {
  static pickPoints(level: number, multiplier = 1): number {
    return Math.round((10 + 2 * (level - 1)) * multiplier);
  }

  static levelBonus(level: number): number {
    return 25 * level;
  }

  /** Applies a correct pick and returns the points awarded. */
  static correct(s: Session, multiplier = 1): number {
    s.correct++;
    s.streak++;
    if (s.streak > s.bestStreak) s.bestStreak = s.streak;
    let pts = ScoreManager.pickPoints(s.level, multiplier);
    if (s.streak % 10 === 0) pts += 5;
    s.score += pts;
    return pts;
  }

  static wrong(s: Session): void {
    s.wrong++;
    s.streak = 0;
  }

  /** Level bonus plus, in Timed mode, 10 points for every second left on the clock. */
  static levelComplete(s: Session, timeLeftSec = 0): number {
    const bonus = ScoreManager.levelBonus(s.level) + Math.round(Math.max(0, timeLeftSec) * 10);
    s.score += bonus;
    return bonus;
  }
}
