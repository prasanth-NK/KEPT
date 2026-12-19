/**
 * The kinds a new shop can pick today. This file is safe for the browser, so
 * the signup form and the server use the same labels, copy and colours.
 */
export const SIGNUP_KINDS = [
  "stamps",
  "spin",
  "points",
  "levels",
  "prepaid",
  "membership",
  "pack",
  "coupon",
] as const;

export type SignupKind = (typeof SIGNUP_KINDS)[number];

export type SignupKindUI = {
  label: string;
  note: string;
  rewardLabel: string;
  placeholder: string;
  colors: {
    background: string;
    foreground: string;
    accent: string;
  };
};

export const SIGNUP_KIND_UI: Record<SignupKind, SignupKindUI> = {
  stamps: {
    label: "Stamps",
    note: "8 stamps. The first one is on us.",
    rewardLabel: "What do they earn?",
    placeholder: "A free flat white",
    colors: { background: "#1B1A16", foreground: "#F6F2E7", accent: "#C9F25A" },
  },
  spin: {
    label: "Spin to win",
    note: "8 stamps. A full card spins a prize wheel.",
    rewardLabel: "What is the top prize?",
    placeholder: "A free margarita",
    colors: { background: "#2B160F", foreground: "#FFF3E6", accent: "#FF9E55" },
  },
  points: {
    label: "Points",
    note: "10 points a visit. 60 points earn the reward.",
    rewardLabel: "What is the reward?",
    placeholder: "A free cinnamon bun",
    colors: { background: "#2A1B3D", foreground: "#F7F2FF", accent: "#F3ADD9" },
  },
  levels: {
    label: "Levels",
    note: "Regular, Silver at 5 visits, Gold at 12.",
    rewardLabel: "What is the top perk?",
    placeholder: "15% off every visit",
    colors: { background: "#17201E", foreground: "#F2F6F3", accent: "#BCD8C1" },
  },
  prepaid: {
    label: "Prepaid",
    note: "A balance. 10% extra on every top-up.",
    rewardLabel: "What is the top-up bonus?",
    placeholder: "10% extra on every top-up",
    colors: { background: "#10241C", foreground: "#F1F7F2", accent: "#9BE9A8" },
  },
  membership: {
    label: "Membership",
    note: "2 visits a month, paid at the counter.",
    rewardLabel: "What is the plan called?",
    placeholder: "Nail club",
    colors: { background: "#251325", foreground: "#FBF2FB", accent: "#E7B6EA" },
  },
  pack: {
    label: "Visit pack",
    note: "10 visits, valid for 180 days.",
    rewardLabel: "What is the pack called?",
    placeholder: "10 class pack",
    colors: { background: "#1B1C2B", foreground: "#F2F3FC", accent: "#B9C1F5" },
  },
  coupon: {
    label: "Coupon",
    note: "One use. 30 days from the join date.",
    rewardLabel: "What is the offer?",
    placeholder: "20% off your first order",
    colors: { background: "#203A2E", foreground: "#F5F1E4", accent: "#E4C466" },
  },
};

export function isSignupKind(value: string | undefined): value is SignupKind {
  return (SIGNUP_KINDS as readonly string[]).includes(value ?? "");
}
