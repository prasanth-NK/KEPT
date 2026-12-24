import CampaignProgress from "@/components/CampaignProgress";
import MessagesForm from "@/components/MessagesForm";
import { requireStaff } from "@/lib/auth";
import { audienceLabel } from "@/lib/messages/audience";
import { progressOf, recentCampaigns, recentSends, type CampaignRow } from "@/lib/messages/campaigns";
import { formatInZone } from "@/lib/messages/quiet";
import { ensureSeed } from "@/lib/seed";
import CounterPageHeader from "@/components/counter/CounterPageHeader";

export const dynamic = "force-dynamic";

function statusLabel(campaign: CampaignRow, timezone: string): string {
  const total = Number(campaign.total);
  const done = Number(campaign.sent) + Number(campaign.skipped) + Number(campaign.failed);

  if (campaign.status === "sending") return `Sending ${done} of ${total > 0 ? total : "?"}`;
  if (campaign.status === "sent") {
    const failed = Number(campaign.failed);
    return `${Number(campaign.sent)} sent · ${Number(campaign.skipped)} skipped${failed > 0 ? ` · ${failed} failed` : ""}`;
  }
  if (campaign.next_try_ms) return `Trying again · ${Number(campaign.sent)} of ${total}`;
  if (campaign.send_at_ms <= Date.now()) return "Starting in the background";
  return `Scheduled for ${formatInZone(campaign.send_at_ms, timezone)}`;
}

export default async function MessagesPage() {
  await ensureSeed();
  const { shop, staff } = await requireStaff();
  const campaigns = await recentCampaigns(shop.id);
  const sends = await recentSends(shop.id);
  const now = Date.now();
  const live =
    campaigns.find(
      (campaign) =>
        campaign.status === "sending" ||
        (campaign.status === "scheduled" && campaign.send_at_ms <= now),
    ) ?? null;

  const quiet =
    shop.quiet_start === shop.quiet_end
      ? "Quiet hours are off."
      : `Quiet from ${String(shop.quiet_start).padStart(2, "0")}:00 to ${String(shop.quiet_end).padStart(2, "0")}:00, ${shop.timezone}.`;

  return (
    <>
      <CounterPageHeader
        eyebrow="Messages"
        title="Messages"
        description={`A message sits on the back of the card and pushes an update to the phone. One card gets up to ${shop.messages_per_week} a week.`}
      />

      <div className="mt-4 flex flex-wrap gap-2 text-[14px]">
        <span className="rounded-full border border-line bg-surface px-3 py-1.5 text-muted">{quiet}</span>
        <span className="rounded-full border border-line bg-surface px-3 py-1.5 text-muted">
          Up to {shop.messages_per_week} a week, one card
        </span>
        {shop.halfway_gift ? (
          <span className="rounded-full bg-lime px-3 py-1.5 font-medium text-shopink">Halfway gift on</span>
        ) : null}
        {shop.birthday_bonus ? (
          <span className="rounded-full bg-lime px-3 py-1.5 font-medium text-shopink">Birthday gift on</span>
        ) : null}
        {shop.winback ? (
          <span className="rounded-full bg-lime px-3 py-1.5 font-medium text-shopink">Win-back on</span>
        ) : null}
      </div>

      <MessagesForm timezone={shop.timezone} showAutomation={staff.role === "owner" || staff.role === "manager"} />

      {live ? (
        <section className="mt-4 rounded-[24px] border border-lime bg-surface p-5">
          <CampaignProgress key={live.id} initial={progressOf(live)} />
        </section>
      ) : null}

      <section className="mt-6">
        <h2 className="font-display text-[18px] font-medium tracking-[-0.03em] text-shopink">Recent messages</h2>

        {campaigns.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-line bg-surface p-5">
            <p className="text-[14px] text-paper/90">No message has gone out yet.</p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
              Write one above, or wait for a birthday or a win-back.
            </p>
          </div>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface divide-y divide-line/70">
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="px-6 py-4">
                <div className="text-[14px] leading-relaxed text-paper/90">{campaign.text}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted">
                  <span>{audienceLabel(campaign.audience)}</span>
                  <span>{formatInZone(campaign.send_at_ms, shop.timezone)}</span>
                  <span className={campaign.status === "sent" ? "text-paper/70" : "font-medium text-shopink"}>
                    {statusLabel(campaign, shop.timezone)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6">
        <h2 className="font-display text-[18px] font-medium tracking-[-0.03em] text-shopink">What went out</h2>

        {sends.length === 0 ? (
          <p className="mt-3 text-[13.5px] text-muted">Nothing has reached a card yet.</p>
        ) : (
          <ul className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface divide-y divide-line/70">
            {sends.map((send) => (
              <li key={send.id} className="px-6 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[14px] leading-relaxed text-paper/90">{send.text}</span>
                  <span className="shrink-0 text-[10.5px] text-muted">
                    {formatInZone(send.sent_ms, shop.timezone)}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
                  <span className="text-shopink">
                    {send.kind === "birthday" ? "Birthday" : send.kind === "winback" ? "Win-back" : "Campaign"}
                  </span>
                  <span>{send.member_name ?? "Card"}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
