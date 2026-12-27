import type { CardKind } from "@/lib/cards/kind";

export type CardColors = {
  /** Card background, hex like #111111 */
  background: string;
  /** Main text, hex */
  foreground: string;
  /** Stamps and labels, hex */
  accent: string;
};

export type CardLocation = {
  latitude: number;
  longitude: number;
  /** Meters. Apple shows the pass on the lock screen inside this radius. */
  radius: number;
  /** Lock screen line, for example "You are near Marlow Coffee" */
  text: string;
};

/**
 * Everything the card shows. Stored as JSON so new card types can add fields
 * without a migration.
 */
export type CardState = {
  shopName: string;
  shopSlug: string;
  reward: string;
  stamps: number;
  stampsNeeded: number;
  memberName: string;
  memberCode: string;
  colors: CardColors;
  /** Phase 2: every shop location. */
  locations?: CardLocation[];
  /** Older card rows stored one location here. Read it through cardLocations(). */
  location?: CardLocation | null;
  /** Short line shown on the lock screen with each update. */
  note: string;
  /** The last message from the shop. It sits on the back of the card. */
  message?: string;
  /** Phase 7. Old rows had no kind, so they are stamp cards. */
  kind?: CardKind;
  couponTitle?: string;
  couponDetails?: string;
  validUntilMs?: number;
  couponUsedMs?: number | null;
  /** Phase 7 points card. */
  points?: number;
  pointsNeeded?: number;
  pointsPerVisit?: number;
  /** Phase 7 spin card. */
  spinPrizes?: { label: string; weight: number }[];
  spinPrize?: string | null;
  spinWonMs?: number | null;
  /** Phase 7 levels card. Visits live in `stamps`, so the level climbs. */
  levels?: { name: string; visits: number; perk: string }[];
  /** Phase 7 prepaid card. */
  balanceCents?: number;
  bonusPercent?: number;
  /** Phase 7 membership card. */
  membershipName?: string;
  visitsLeft?: number;
  visitsPerPeriod?: number;
  period?: "month" | "week";
  periodEndMs?: number;
  membershipPriceCents?: number;
  /** Phase 7 visit pack. */
  packName?: string;
  packVisits?: number;
  packValidDays?: number;
  packEndMs?: number;
  packPriceCents?: number;
};

export type CardKindField = CardKind;

export type CardRow = {
  serial: string;
  pass_type: string;
  version: number;
  auth_token: string;
  content: CardState;
  updated_ms: number;
  shop_id: string | null;
  member_code: string | null;
  code_secret: string | null;
  code_token: string | null;
  last_step: number;
  last_stamp_ms: number;
  visits: number;
  birthday_month: number | null;
  birthday_day: number | null;
  birthday_year: number | null;
  last_winback_ms: number;
  last_second_visit_ms?: number;
  scratch_revealed_ms?: number;
  created_ms?: number | null;
  google_saved_ms?: number | null;
  google_synced_version?: number;
  card_type: CardKind;
  marketing_opt_in_ms?: number | string | null;
  silent_update?: boolean;
};

/** What the UI and the demo endpoints report about the last pass build. */
export type BuildInfo = {
  version: number;
  updatedMs: number;
  ms: number;
  cached: boolean;
  sizeKb: number;
  mode: "apple" | "dev";
  passTypeId: string;
  webServiceUrl: string;
};

/** Old cards keep one location; new cards keep a list. */
export function cardLocations(card: CardState): CardLocation[] {
  if (card.locations?.length) return card.locations;
  return card.location ? [card.location] : [];
}
