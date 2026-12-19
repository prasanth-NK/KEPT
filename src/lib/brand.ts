// The product name lives here. Change it in one place.
export const brand = {
  name: "Kept.",
  displayName: "Kept",
  tagline: "The card your regulars keep.",
  supportEmail: process.env.SUPPORT_EMAIL?.trim() || "hello@keptcards.com",
};

export function customerFacingName() {
  return brand.displayName;
}
