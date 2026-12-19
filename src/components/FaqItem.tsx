"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Spring, prefersReducedMotion } from "@/lib/motion/spring";

type Props = {
  q: string;
  a: string;
  className?: string;
  questionClassName?: string;
  answerClassName?: string;
};

/**
 * A question that opens with a spring. Tap again while it moves and it turns
 * around from the height it is on, with its velocity kept.
 */
export default function FaqItem({ q, a, className = "", questionClassName = "", answerClassName = "" }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const springRef = useRef<Spring | null>(null);
  const openRef = useRef(false);
  const targetRef = useRef(0);

  useEffect(() => {
    const spring = new Spring(0, { response: 0.36, damping: 0.92 }, (value) => {
      const body = bodyRef.current;
      if (!body) return;
      const height = Math.max(0, value);
      if (openRef.current && Math.abs(height - targetRef.current) < 0.6) {
        body.style.height = "auto";
      } else {
        body.style.height = `${height}px`;
      }
      body.style.opacity = String(Math.min(1, height / 18));
    });
    springRef.current = spring;
    return () => spring.stop();
  }, []);

  function toggle() {
    const body = bodyRef.current;
    const inner = innerRef.current;
    const spring = springRef.current;
    if (!body || !inner || !spring) return;

    const next = !open;
    const from = body.getBoundingClientRect().height;
    const to = next ? inner.scrollHeight : 0;

    setOpen(next);
    openRef.current = next;
    targetRef.current = to;

    if (Math.abs(spring.current - from) > 1) spring.set(from);

    if (prefersReducedMotion()) {
      spring.set(to);
      return;
    }
    spring.to(to);
  }

  return (
    <div className={`border-t border-shopink/15 ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={id}
        className="flex w-full cursor-pointer items-start justify-between gap-4 py-5 text-left"
      >
        <span className={`font-display text-[18px] font-medium leading-snug ${questionClassName}`}>
          {q}
        </span>
        <span
          aria-hidden="true"
          className={`mt-0.5 shrink-0 text-[20px] text-quiet transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            open ? "rotate-45" : ""
          }`}
        >
          +
        </span>
      </button>
      <div
        id={id}
        ref={bodyRef}
        aria-hidden={!open}
        className="overflow-hidden"
        style={{ height: 0, opacity: 0 }}
      >
        <div ref={innerRef}>
          <p className={`max-w-[52ch] pb-5 text-[15px] leading-[1.6] text-quiet ${answerClassName}`}>
            {a}
          </p>
        </div>
      </div>
    </div>
  );
}
