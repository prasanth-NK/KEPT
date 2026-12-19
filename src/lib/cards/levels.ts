import type { CardFace, FaceInput } from "./engine";
import { levelFor, levelsFor } from "./wallet";

/** Levels by visits. A visit never moves a member down. */
export function levelsFace(input: FaceInput): CardFace {
  const levels = input.levels?.length
    ? input.levels
    : levelsFor({ card_config: {}, reward: input.reward });
  const visits = Math.max(0, input.stamps);
  const { current, next } = levelFor(levels, visits);
  return {
    kind: "levels",
    label: "Levels",
    headline: "Your level",
    value: current.name,
    target: "",
    unit: "",
    reward: current.perk,
    toGo: next ? `${next.visits - visits} to ${next.name}` : "Top level",
    ready: false,
    status: current.name,
    actionLabel: "Add a visit",
    details: levels.map((level) => `${level.name} at ${level.visits} visits: ${level.perk}`).join(". "),
    endsMs: 0,
    earned: visits,
    total: next?.visits ?? Math.max(1, visits),
    used: false,
    dots: false,
    coupon: false,
    level: current.name,
    nextLevel: next ? next.name : null,
    levelProgress: next ? (visits - current.visits) / Math.max(1, next.visits - current.visits) : 1,
  };
}
