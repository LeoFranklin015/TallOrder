export type Ease = (t: number) => number;
export const ease = {
  linear: (t: number) => t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
  outCubic: (t: number) => 1 - (1 - t) ** 3,
} satisfies Record<string, Ease>;

type Tween = {
  start: number;
  dur: number;
  fn: (t: number) => void;
  ease: Ease;
  resolve: () => void;
};

export class Tweens {
  private list: Tween[] = [];
  private now = 0;
  speed = 1;

  add(
    dur: number,
    fn: (t: number) => void,
    e: Ease = ease.outQuad,
    delay = 0
  ): Promise<void> {
    return new Promise((resolve) => {
      this.list.push({
        start: this.now + delay,
        dur: Math.max(dur / this.speed, 1),
        fn,
        ease: e,
        resolve,
      });
    });
  }

  wait(ms: number): Promise<void> {
    return this.add(ms, () => undefined, ease.linear);
  }

  update(nowMs: number) {
    this.now = nowMs;
    const keep: Tween[] = [];
    for (const tw of this.list) {
      const t = (nowMs - tw.start) / tw.dur;
      if (t < 0) {
        keep.push(tw);
        continue;
      }
      if (t >= 1) {
        tw.fn(1);
        tw.resolve();
      } else {
        tw.fn(tw.ease(t));
        keep.push(tw);
      }
    }
    this.list = keep;
  }

  finishAll() {
    for (const tw of this.list) {
      tw.fn(1);
      tw.resolve();
    }
    this.list = [];
  }

  setClock(nowMs: number) {
    this.now = nowMs;
  }
}
