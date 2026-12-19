import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MarkDone from "@/components/design/MarkDone";
import { ensureSeed } from "@/lib/seed";
import {
  cleanupDesignRequests,
  inboxKeyMatches,
  listDesignRequests,
  type DesignRequest,
} from "@/lib/design-request";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Design inbox · Kept",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function when(ms: number): string {
  return new Date(ms).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

function assetUrl(request: DesignRequest, index: number, key: string): string {
  return `/api/design/inbox/asset?id=${encodeURIComponent(request.id)}&index=${index}&key=${encodeURIComponent(key)}`;
}

export default async function DesignInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  await ensureSeed();
  const { key } = await searchParams;
  if (!inboxKeyMatches(key)) notFound();

  await cleanupDesignRequests();
  const requests = await listDesignRequests();
  const fresh = requests.filter((request) => request.status === "new").length;
  const inboxKey = key ?? "";

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-shopink">Private</p>
          <h1 className="mt-1.5 text-[34px] leading-[1.02] tracking-[-0.05em] sm:text-[38px]">Design inbox</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
            Requests from <span className="font-mono text-paper/80">/design</span>. Draw the
            card, reply by email, then mark it done.
          </p>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-[0.18em] text-muted">New</div>
          <div className="text-[24px] font-semibold leading-none text-shopink">{fresh}</div>
          <div className="mt-1 text-[10.5px] text-muted">{requests.length} total</div>
        </div>
      </header>

      <p className="mt-4 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3 text-[11.5px] leading-relaxed text-warning">
        This page is private. Keep the link to yourself. In production, set
        <span className="font-mono"> DESIGN_INBOX_KEY </span>
        to a long random value.
      </p>

      {requests.length === 0 ? (
        <p className="mt-8 text-[13px] text-muted">No request yet.</p>
      ) : (
        <div className="mt-6 space-y-4">
          {requests.map((request) => (
            <article
              key={request.id}
              className={`rounded-2xl border p-5 ${
                request.status === "new" ? "border-lime/25 bg-lime/[0.03]" : "border-line bg-panel/30"
              }`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span
                    className={`text-[10px] uppercase tracking-[0.18em] ${
                      request.status === "new" ? "font-semibold text-shopink" : "text-muted"
                    }`}
                  >
                    {request.status === "new" ? "New request" : "Done"}
                  </span>
                  <h2 className="mt-1 text-[17px] leading-tight">{request.shopName}</h2>
                </div>
                <span className="text-[10.5px] text-muted">{when(request.createdMs)}</span>
              </div>

              <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                {request.contactName} ·{" "}
                <a href={`mailto:${request.email}`} className="text-paper/85 underline decoration-line underline-offset-4 hover:text-paper">
                  {request.email}
                </a>{" "}
                · {request.shopKind}
                {request.instagram ? (
                  <>
                    {" "}·{" "}
                    <a
                      href={`https://instagram.com/${encodeURIComponent(request.instagram)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-paper/85 underline decoration-line underline-offset-4 hover:text-paper"
                    >
                      @{request.instagram}
                    </a>
                  </>
                ) : null}
              </p>
              <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                D-{request.id.toUpperCase()}
              </p>

              {request.reward ? (
                <p className="mt-2.5 text-[12px] text-paper/85">
                  <span className="text-muted">Reward:</span> {request.reward}
                </p>
              ) : null}

              {request.notes ? (
                <p className="mt-2 whitespace-pre-line text-[12px] leading-relaxed text-paper/80">
                  {request.notes}
                </p>
              ) : null}

              {request.assets.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {request.assets.map((asset, index) => (
                    <a
                      key={`${asset.kind}-${index}`}
                      href={assetUrl(request, index, inboxKey)}
                      target="_blank"
                      rel="noreferrer"
                      className="block overflow-hidden rounded-xl border border-line bg-ink"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={assetUrl(request, index, inboxKey)}
                        alt={asset.kind === "logo" ? "Logo" : `Shop photo ${index}`}
                        className="h-24 w-32 object-contain"
                      />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="mt-2.5 text-[11.5px] text-muted">
                  No pictures. Use the Instagram profile or reply for one.
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line/70 pt-3">
                {request.status === "new" ? (
                  <MarkDone id={request.id} inboxKey={inboxKey} />
                ) : (
                  <span className="text-[11.5px] text-muted">
                    Done{request.doneMs ? ` · ${when(request.doneMs)}` : ""}
                  </span>
                )}
                <span className="text-[11px] text-muted">
                  Reply from your own inbox, with the finished card.
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
