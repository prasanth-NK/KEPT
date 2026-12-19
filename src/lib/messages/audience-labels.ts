/** Audience names and hints. Safe for the browser. */
export type Audience = "everyone" | "regulars" | "near" | "lapsed";

export const AUDIENCES: { value: Audience; label: string; hint: string }[] = [
  { value: "everyone", label: "Everyone", hint: "Every card in this shop." },
  { value: "regulars", label: "Regulars", hint: "4 or more visits." },
  { value: "near", label: "Close to a reward", hint: "2 or fewer stamps to go." },
  { value: "lapsed", label: "Not seen in 30 days", hint: "No stamp for a month." },
];

export function isAudience(value: string): value is Audience {
  return AUDIENCES.some((audience) => audience.value === value);
}

export function audienceLabel(value: string): string {
  return AUDIENCES.find((audience) => audience.value === value)?.label ?? value;
}
