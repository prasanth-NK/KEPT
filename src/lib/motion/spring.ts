/**
 * A small spring engine, following Apple's two-parameter model:
 * "response" is the period of the spring in seconds, "damping" is the ratio
 * (1 = no overshoot). It is interruptible by design: call to() again at any
 * time and the motion continues from the live value and velocity.
 */
export type SpringOptions = {
  /** Seconds for one natural cycle. Lower is snappier. */
  response?: number;
  /** 1 = critically damped. Below 1 overshoots. */
  damping?: number;
};

export class Spring {
  private value: number;
  private velocity = 0;
  private target: number;
  private raf = 0;
  private last = 0;
  private readonly response: number;
  private readonly damping: number;
  private readonly onFrame: (value: number) => void;

  constructor(value: number, options: SpringOptions, onFrame: (value: number) => void) {
    this.value = value;
    this.target = value;
    this.response = options.response ?? 0.4;
    this.damping = options.damping ?? 1;
    this.onFrame = onFrame;
  }

  get current() {
    return this.value;
  }

  /** Jump to a value and stop. Use while a finger owns the motion. */
  set(value: number) {
    this.stop();
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.onFrame(value);
  }

  /** Animate to a target, carrying the given velocity (units per second). */
  to(target: number, velocity = 0) {
    this.target = target;
    this.velocity = velocity;
    if (this.raf) return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private tick = (now: number) => {
    if (!this.last) this.last = now;
    const frame = Math.min((now - this.last) / 1000, 1 / 20);
    this.last = now;

    const omega = (2 * Math.PI) / this.response;
    const stiffness = omega * omega;
    const friction = 2 * omega * this.damping;

    // Fixed sub-steps keep the spring stable when a frame runs long.
    const steps = Math.max(1, Math.ceil(frame / (1 / 240)));
    const dt = frame / steps;
    for (let i = 0; i < steps; i += 1) {
      const force = -stiffness * (this.value - this.target) - friction * this.velocity;
      this.velocity += force * dt;
      this.value += this.velocity * dt;
    }

    this.onFrame(this.value);

    if (Math.abs(this.value - this.target) < 0.0005 && Math.abs(this.velocity) < 0.005) {
      this.value = this.target;
      this.velocity = 0;
      this.onFrame(this.value);
      this.raf = 0;
      return;
    }

    this.raf = requestAnimationFrame(this.tick);
  };
}

/** Apple's exponential-decay projection: where a flick is going to rest. */
export function project(velocity: number, decelerationRate = 0.998) {
  return (velocity / 1000) * (decelerationRate / (1 - decelerationRate));
}

export function prefersReducedMotion() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
