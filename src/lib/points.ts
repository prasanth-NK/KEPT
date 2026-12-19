import type { Shop } from "@/lib/shops";

export type PointsConfig = {
  /** Points added for one staff visit. */
  pointsPerVisit: number;
  /** Points needed for one reward. */
  rewardPoints: number;
};

/** Read the points settings from the shop JSON, with safe defaults. */
export function pointsConfig(shop: Pick<Shop, "card_config">): PointsConfig {
  const config = (shop.card_config ?? {}) as Partial<PointsConfig>;
  const pointsPerVisit =
    Number.isInteger(config.pointsPerVisit) && Number(config.pointsPerVisit) > 0
      ? Math.min(500, Number(config.pointsPerVisit))
      : 10;
  const rewardPoints =
    Number.isInteger(config.rewardPoints) && Number(config.rewardPoints) >= 2
      ? Math.min(10_000, Number(config.rewardPoints))
      : 60;
  return { pointsPerVisit, rewardPoints };
}
