import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brand } from "@/lib/brand";
import { listOutbox } from "@/lib/email";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Email outbox · ${brand.name}`,
  robots: { index: false, follow: false },
};

export default async function OutboxPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const rows = await listOutbox(50);

  return (
    <main className="mx-auto max-w-3xl px-5 py-10">
      <p className="text-[11px] uppercase tracking-[0.2em] text-muted">Local only</p>
      <h1 className="mt-2 font-display text-[38px] leading-none font-medium tracking-[-0.05em]">
        Email outbox
      </h1>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">
        Messages are queued here until <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> are
        set. This page is blocked in production.
      </p>

      <div className="mt-6 space-y-3">
        {rows.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-[13px] text-muted">
            No messages yet.
          </p>
        ) : null}
        {rows.map((row) => (
          <details key={row.id} className="rounded-2xl border border-line bg-surface p-4">
            <summary className="cursor-pointer text-[13px]">
              <span className="font-medium">{row.subject}</span>
              <span className="text-muted"> · {row.to_email}</span>
              <span className="ml-2 text-[11px] text-muted">
                {new Date(row.created_ms).toLocaleString("en-GB")}
              </span>
              <span className="ml-2 text-[10.5px] uppercase tracking-[0.12em] text-muted">
                {row.sent_ms ? "sent" : row.error ? "failed" : "queued"}
              </span>
            </summary>
            {row.error ? <p className="mt-3 text-[12px] text-danger">{row.error}</p> : null}
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-[12px] leading-relaxed text-muted">
              {row.text}
            </pre>
          </details>
        ))}
      </div>
    </main>
  );
}
