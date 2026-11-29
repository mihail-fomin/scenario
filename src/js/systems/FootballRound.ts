export const FOOTBALL_ATTEMPTS = 3;
export const BALL_START = { x: 26, y: 0.36, z: 18 };
export const GOAL_X = 35;
export const GOAL_HALF_WIDTH = 1.8;
export const GOAL_POST_RADIUS = 0.06;
export const BALL_RADIUS = 0.25;
export const AIM_RANGE = 4;
export const SCORING_HALF_WIDTH = GOAL_HALF_WIDTH - GOAL_POST_RADIUS - BALL_RADIUS;

const FLIGHT_SECONDS = 0.85;
const RESULT_SECONDS = 0.6;
const FLIGHT_END_X = GOAL_X + 1.1;

export function isGoal(z: number): boolean {
  return z >= BALL_START.z - SCORING_HALF_WIDTH && z <= BALL_START.z + SCORING_HALF_WIDTH;
}

export class FootballRound {
  public readonly ball = { ...BALL_START, roll: 0 };
  public attempts = 0;
  public goals = 0;
  public aim = 0;
  public result: 'goal' | 'miss' | null = null;
  public phase: 'aim' | 'flight' | 'result' | 'complete' = 'aim';
  private elapsed = 0;
  private shotAim = 0;

  public shoot(): boolean {
    if (this.phase !== 'aim') return false;
    this.phase = 'flight';
    this.result = null;
    this.elapsed = 0;
    this.shotAim = this.aim;
    return true;
  }

  /** Returns the result once, when the ball crosses the goal line. */
  public update(dt: number): 'goal' | 'miss' | undefined {
    this.elapsed += dt;
    if (this.phase === 'aim') {
      this.aim = Math.sin(this.elapsed * 2.4);
    } else if (this.phase === 'flight') {
      const distance = Math.min(1, this.elapsed / FLIGHT_SECONDS) * (FLIGHT_END_X - BALL_START.x);
      this.ball.x = BALL_START.x + distance;
      this.ball.z = BALL_START.z + distance / (GOAL_X - BALL_START.x) * this.shotAim * AIM_RANGE;
      this.ball.roll = distance / BALL_RADIUS;
      if (this.result === null && this.ball.x >= GOAL_X) {
        const zAtLine = BALL_START.z + this.shotAim * AIM_RANGE;
        this.result = isGoal(zAtLine) ? 'goal' : 'miss';
        this.attempts++;
        if (this.result === 'goal') this.goals++;
        return this.result;
      }
      if (this.elapsed >= FLIGHT_SECONDS) {
        this.phase = 'result';
        this.elapsed = 0;
      }
    } else if (this.phase === 'result' && this.elapsed >= RESULT_SECONDS) {
      this.phase = this.attempts === FOOTBALL_ATTEMPTS ? 'complete' : 'aim';
      this.elapsed = 0;
      this.aim = 0;
      Object.assign(this.ball, BALL_START, { roll: 0 });
    }
  }
}
