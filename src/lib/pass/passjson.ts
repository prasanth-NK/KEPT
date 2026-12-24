import { faceForState, type CardFace } from "@/lib/cards/engine";
import { formatDay } from "@/lib/cards/wallet";
import { toRgb } from "@/lib/colors";
import { cardLocations, type CardState } from "./types";

/** The end of the help line on the back of a pass. */
function helpTarget(supportEmail: string | null) {
  return supportEmail ? `Write to ${supportEmail}.` : "Ask the shop for help.";
}

function walletStoreCard(card: CardState, face: CardFace, supportEmail: string | null) {
  const prepaid = face.kind === "prepaid";
  const levels = face.kind === "levels";
  const membership = face.kind === "membership";
  const value = `${face.value} of ${face.total}`;
  const ends = face.endsMs ? formatDay(face.endsMs) : "Not active";
  return {
    headerFields: [{ key: "status", label: prepaid ? "BALANCE" : levels ? "LEVEL" : "VISITS LEFT", value: face.value }],
    primaryFields: [
      {
        key: "value",
        label: prepaid ? "BALANCE" : levels ? "YOUR LEVEL" : "VISITS LEFT",
        value: levels || prepaid ? face.value : value,
        changeMessage: `${card.note} · %@`,
      },
    ],
    secondaryFields: [
      {
        key: "reward",
        label: levels ? "YOUR PERK" : prepaid ? "TOP UP" : membership ? "PLAN" : "PACK",
        value: face.reward,
      },
      {
        key: "ends",
        label: levels ? "NEXT LEVEL" : prepaid ? "STATUS" : membership ? "RENEWS" : "VALID UNTIL",
        value: levels ? face.nextLevel ?? "Top level" : prepaid ? face.toGo : ends,
      },
    ],
    auxiliaryFields: [
      { key: "member", label: "MEMBER", value: card.memberName },
      { key: "code", label: "CODE", value: card.memberCode },
    ],
    backFields: [
      {
        key: "back-how",
        label: "How it works",
        value:
          face.kind === "levels"
            ? "Every visit counts. Your level never goes down. Show this card at the counter."
            : face.kind === "prepaid"
              ? "Top up at the counter, then pay with this balance on a later visit. The balance never expires."
              : face.kind === "membership"
                ? "This card holds a set number of visits. Show it at the counter and the staff marks one visit."
                : "This card holds a pack of visits. Show it at the counter and the staff marks one visit.",
      },
      { key: "back-state", label: "This card", value: prepaid ? face.toGo : `${face.value} of ${face.total}. ${face.toGo}.` },
      ...(card.message ? [{ key: "back-message", label: "From the shop", value: card.message }] : []),
      { key: "back-shop", label: "Shop", value: card.shopName },
      { key: "back-help", label: "Help", value: `Something wrong with this card? ${helpTarget(supportEmail)}` },
      { key: "back-delete", label: "Leave this card", value: "You can delete this card at any time. Tap the card menu in Wallet, then Delete." },
    ],
  };
}

function spinStoreCard(card: CardState, face: CardFace, supportEmail: string | null) {
  const prizes = (card.spinPrizes ?? []).map((prize) => prize.label).join(", ");
  return {
    headerFields: [{ key: "toGo", label: "TO GO", value: face.prize ? "Prize won" : face.ready ? "Spin ready" : `${face.total - face.earned} to go` }],
    primaryFields: [
      { key: "stamps", label: "STAMPS", value: `${face.earned} of ${face.total}`, changeMessage: `${card.note} · %@` },
    ],
    secondaryFields: [
      { key: "prize", label: face.prize ? "PRIZE" : "PRIZES", value: face.prize ?? prizes },
      { key: "reward", label: "REWARD", value: card.reward },
    ],
    auxiliaryFields: [
      { key: "member", label: "MEMBER", value: card.memberName },
      { key: "code", label: "CODE", value: card.memberCode },
    ],
    backFields: [
      { key: "back-how", label: "How it works", value: "Show this card at the counter for a stamp. A full card spins the wheel once." },
      { key: "back-prizes", label: "Prizes", value: prizes },
      ...(face.prize ? [{ key: "back-prize", label: "Your prize", value: face.prize }] : []),
      ...(card.message ? [{ key: "back-message", label: "From the shop", value: card.message }] : []),
      { key: "back-shop", label: "Shop", value: card.shopName },
      { key: "back-help", label: "Help", value: `Something wrong with this card? ${helpTarget(supportEmail)}` },
      { key: "back-delete", label: "Leave this card", value: "You can delete this card at any time. Tap the card menu in Wallet, then Delete." },
    ],
  };
}

export type PassJsonInput = {
  card: CardState;
  serial: string;
  passTypeId: string;
  teamId: string;
  webServiceUrl: string;
  authenticationToken: string;
  /** The support address, or null when none is set. */
  supportEmail: string | null;
  /** Public page with the 20-second counter code. */
  codeUrl?: string;
};

export function buildPassJson(input: PassJsonInput): Record<string, unknown> {
  const { card } = input;
  const face = faceForState(card);
  const total = face.total;
  const remaining = total - face.earned;
  const coupon = face.coupon;
  const points = face.kind === "points";
  const couponStatus = face.status;
  const validUntil = face.endsMs
    ? new Date(face.endsMs).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";

  const pass: Record<string, unknown> = {
    formatVersion: 1,
    passTypeIdentifier: input.passTypeId,
    serialNumber: input.serial,
    teamIdentifier: input.teamId,
    organizationName: card.shopName,
    description: `${card.shopName} ${coupon ? "coupon" : points ? "points" : "stamp"} card`,
    logoText: card.shopName,
    foregroundColor: toRgb(card.colors.foreground),
    backgroundColor: toRgb(card.colors.background),
    labelColor: toRgb(card.colors.accent),
    suppressStripShine: true,
    sharingProhibited: false,
    webServiceURL: input.webServiceUrl,
    authenticationToken: input.authenticationToken,
    storeCard: {
      headerFields: coupon
        ? [{ key: "coupon-status", label: "COUPON", value: couponStatus }]
        : points
          ? [
              {
                key: "toGo",
                label: "TO GO",
                value: face.ready ? "Reward ready" : `${remaining} points to go`,
              },
            ]
          : [
              {
                key: "toGo",
                label: "TO GO",
                value: face.ready ? "Reward ready" : `${remaining} to go`,
              },
            ],
      primaryFields: coupon
        ? [
            {
              key: "coupon",
              label: "OFFER",
              value: couponStatus,
              changeMessage: `${card.note} · %@`,
            },
          ]
        : points
          ? [
              {
                key: "stamps",
                label: "POINTS",
                value: `${face.earned} of ${total}`,
                changeMessage: `${card.note} · %@`,
              },
            ]
          : [
              {
                key: "stamps",
                label: "STAMPS",
                value: `${face.earned} of ${total}`,
                changeMessage: `${card.note} · %@`,
              },
            ],
      secondaryFields: coupon
        ? [
            {
              key: "reward",
              label: "OFFER",
              value: card.reward,
            },
            ...(validUntil ? [{ key: "valid", label: "VALID UNTIL", value: validUntil }] : []),
          ]
        : [
            {
              key: "reward",
              label: "REWARD",
              value: card.reward,
            },
          ],
      auxiliaryFields: coupon
        ? [
            { key: "member", label: "MEMBER", value: card.memberName },
            { key: "code", label: "CODE", value: card.memberCode },
          ]
        : [
            { key: "member", label: "MEMBER", value: card.memberName },
            { key: "code", label: "CODE", value: card.memberCode },
          ],
      backFields: coupon
        ? [
            {
              key: "back-how",
              label: "How it works",
              value: "Show this card at the counter. The coupon works once.",
            },
            {
              key: "back-ready",
              label: "This coupon",
              value: face.used
                ? "This coupon was used."
                : face.status === "Expired"
                  ? "This coupon has expired."
                  : validUntil
                    ? `Ready to use. Valid until ${validUntil}.`
                    : "Ready to use.",
            },
            ...(card.couponDetails
              ? [
                  {
                    key: "back-details",
                    label: "Coupon details",
                    value: card.couponDetails,
                  },
                ]
              : []),
            ...(card.message
              ? [
                  {
                    key: "back-message",
                    label: "From the shop",
                    value: card.message,
                  },
                ]
              : []),
            {
              key: "back-shop",
              label: "Shop",
              value: card.shopName,
            },
            {
              key: "back-help",
              label: "Help",
              value: `Something wrong with this coupon? ${helpTarget(input.supportEmail)}`,
            },
            ...(input.codeUrl
              ? [
                  {
                    key: "back-code",
                    label: "Your live code",
                    value: `Open this page at the counter. The coupon works once. ${input.codeUrl}`,
                  },
                ]
              : []),
            {
              key: "back-delete",
              label: "Leave this card",
              value: "You can delete this card at any time. Tap the card menu in Wallet, then Delete.",
            },
          ]
        : points
          ? [
              {
                key: "back-how",
                label: "How it works",
                value: `Show this card at the counter. One visit adds points. ${total} points get you ${card.reward.toLowerCase()}.`,
              },
              {
                key: "back-ready",
                label: "This visit",
                value: face.ready ? "Your reward is ready. Show this card at the counter." : `${remaining} more points to go.`,
              },
              ...(card.message
                ? [
                    {
                      key: "back-message",
                      label: "From the shop",
                      value: card.message,
                    },
                  ]
                : []),
              {
                key: "back-shop",
                label: "Shop",
                value: card.shopName,
              },
              {
                key: "back-help",
                label: "Help",
                value: `Something wrong with this card? ${helpTarget(input.supportEmail)}`,
              },
              ...(input.codeUrl
                ? [
                    {
                      key: "back-code",
                      label: "Your live code",
                      value: `Open this page at the counter. The number changes every 20 seconds. ${input.codeUrl}`,
                    },
                  ]
                : []),
              {
                key: "back-delete",
                label: "Leave this card",
                value: "You can delete this card at any time. Tap the card menu in Wallet, then Delete.",
              },
            ]
          : [
            {
              key: "back-how",
              label: "How it works",
              value: `Show this card at the counter. One stamp for each visit. ${total} stamps get you ${card.reward.toLowerCase()}.`,
            },
            {
              key: "back-ready",
              label: "This visit",
              value: face.ready ? "Your reward is ready. Show this card at the counter." : `${remaining} more ${remaining === 1 ? "visit" : "visits"} to go.`,
            },
            ...(card.message
              ? [
                  {
                    key: "back-message",
                    label: "From the shop",
                    value: card.message,
                  },
                ]
              : []),
            {
              key: "back-shop",
              label: "Shop",
              value: card.shopName,
            },
            {
              key: "back-help",
              label: "Help",
              value: `Something wrong with this card? ${helpTarget(input.supportEmail)}`,
            },
            ...(input.codeUrl
              ? [
                  {
                    key: "back-code",
                    label: "Your live code",
                    value: `Open this page at the counter. The number changes every 20 seconds. ${input.codeUrl}`,
                  },
                ]
              : []),
            {
              key: "back-delete",
              label: "Leave this card",
              value: "You can delete this card at any time. Tap the card menu in Wallet, then Delete.",
            },
          ],
    },
    barcodes: [
      {
        format: "PKBarcodeFormatQR",
        message: input.serial,
        messageEncoding: "iso-8859-1",
        altText: card.memberCode,
      },
    ],
  };

  if (face.kind === "spin") {
    pass.description = `${card.shopName} spin card`;
    pass.storeCard = spinStoreCard(card, face, input.supportEmail);
  }
  if (face.kind === "levels" || face.kind === "prepaid" || face.kind === "membership" || face.kind === "pack") {
    pass.description = `${card.shopName} ${face.label.toLowerCase()} card`;
    pass.storeCard = walletStoreCard(card, face, input.supportEmail);
  }

  const locations = cardLocations(card);
  if (locations.length > 0) {
    pass.locations = locations.slice(0, 10).map((location) => ({
      latitude: location.latitude,
      longitude: location.longitude,
      relevantText: location.text,
    }));
    pass.maxDistance = Math.round(Math.max(...locations.map((location) => location.radius)));
  }

  return pass;
}
