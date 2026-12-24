// Port of KEPT src/lib/motion/spring.ts (Apple two-parameter spring: response in seconds, damping ratio).
// Same maths and fixed sub-steps, so the motion matches the app's helper.
export class Spring {
  constructor(value, options, onFrame) {
    this.value = value; this.velocity = 0; this.target = value; this.raf = 0; this.last = 0;
    this.response = options.response ?? 0.4; this.damping = options.damping ?? 1; this.onFrame = onFrame;
    this.onRest = null;
  }
  get current() { return this.value; }
  set(value) { this.stop(); this.value = value; this.target = value; this.velocity = 0; this.onFrame(value); }
  to(target, velocity = 0) {
    this.target = target; this.velocity = velocity;
    if (this.raf) return;
    this.last = 0; this.raf = requestAnimationFrame(this.tick);
  }
  stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  tick = (now) => {
    if (!this.last) this.last = now;
    const frame = Math.min((now - this.last) / 1000, 1 / 20);
    this.last = now;
    const omega = (2 * Math.PI) / this.response;
    const stiffness = omega * omega;
    const friction = 2 * omega * this.damping;
    const steps = Math.max(1, Math.ceil(frame / (1 / 240)));
    const dt = frame / steps;
    for (let i = 0; i < steps; i += 1) {
      const force = -stiffness * (this.value - this.target) - friction * this.velocity;
      this.velocity += force * dt;
      this.value += this.velocity * dt;
    }
    this.onFrame(this.value);
    if (Math.abs(this.value - this.target) < 0.0005 && Math.abs(this.velocity) < 0.005) {
      this.value = this.target; this.velocity = 0; this.onFrame(this.value); this.raf = 0;
      if (this.onRest) this.onRest();
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  };
}
export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
