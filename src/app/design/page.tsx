import type { Metadata } from "next";
import Link from "next/link";
import DesignRequestForm from "@/components/DesignRequestForm";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";

// Render on each request, so the support address and company details come
// from the running environment, not from the values at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Free card design · Kept",
  description:
    "We design your loyalty card for free. Send your logo and shop details, and get the finished card in one working day.",
};

const dots = Array.from({ length: 8 });

export default function DesignPage() {
  return (
    <div className="min-h-screen bg-wall text-shopink">
      <SiteHeader />

      <main className="mx-auto w-full max-w-[1160px] px-5 pt-8 pb-12 sm:px-8">
        <section className="grid gap-10 lg:grid-cols-[0.98fr_1.02fr] lg:items-start lg:gap-14 lg:pt-4">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-shopink/12 bg-sheet px-3.5 py-1 text-[13px] font-medium text-muted">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-lime" />
              Done for you · Free design
            </p>
            <h1 className="mt-4 font-display text-[50px] leading-[0.94] font-medium tracking-[-0.06em] sm:text-[66px] sm:leading-[0.92]">
              We&apos;ll design
              <br />
              your loyalty card.
            </h1>
            <p className="mt-5 max-w-[52ch] text-[16px] leading-[1.55] text-muted">
              Tell us about your shop and send your logo. We&apos;ll email you the
              finished card within 1 working day, ready for Apple Wallet and Google
              Wallet.
            </p>

            <div className="mt-7 rounded-[28px] border border-shopink/14 bg-sheet p-6 shadow-[0_24px_54px_-32px_rgba(20,20,16,0.2)] sm:p-8">
              <DesignRequestForm />
            </div>
          </div>

          <aside className="lg:sticky lg:top-24">
            <div className="rounded-[26px] border border-shopink/16 p-6 shadow-[0_28px_60px_-28px_rgba(20,20,16,0.45)]" style={{ background: "#141410", color: "#f5f1e4" }}>
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-full" style={{ background: "#8ed462" }}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: "#141410" }} />
                  </span>
                  <span className="text-[14px] font-medium">Marlow Coffee</span>
                </span>
                <span className="text-[9px] uppercase tracking-[0.18em] opacity-70">Wallet</span>
              </div>

              <div className="mt-5 flex items-baseline gap-2">
                <span className="font-display text-[36px] font-medium leading-none tabular-nums tracking-[-0.04em]">5</span>
                <span className="text-[12px] opacity-70">of 8</span>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed opacity-75">A free flat white</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {dots.map((_, index) => (
                  <span
                    key={index}
                    className="h-4 w-4 rounded-full"
                    style={
                      index < 5
                        ? { background: "#8ed462" }
                        : { border: "1.5px solid rgba(245,241,228,0.3)" }
                    }
                  />
                ))}
              </div>

              <div
                className="mt-5 flex items-end justify-between gap-3 border-t pt-3"
                style={{ borderColor: "rgba(245,241,228,0.14)" }}
              >
                <div>
                  <div className="text-[8.5px] uppercase tracking-[0.18em] opacity-70">Reward</div>
                  <div className="mt-0.5 text-[11px]">A free flat white</div>
                </div>
                <div className="text-right">
                  <div className="text-[8.5px] uppercase tracking-[0.18em] opacity-70">To go</div>
                  <div className="mt-0.5 text-[10.5px] opacity-65">3 visits</div>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-[26px] border border-shopink/14 bg-sheet p-6 shadow-[0_18px_40px_-28px_rgba(20,20,16,0.18)]">
              <div className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted">What you get</div>
              <ul className="mt-3 space-y-2.5">
                {[
                  "A card in your colours, with your logo and a photo of your shop",
                  "Your reward, stamp count and card kind set up for you",
                  "A PNG and the join page, ready when you say yes",
                  "Free, on every plan. Nothing charged until you use it",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-muted">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-lime" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-shopink/10 pt-3 text-[13px] leading-relaxed text-muted">
                Rather do it yourself?{" "}
                <Link
                  href="/signup"
                  className="text-shopink underline decoration-shopink/30 underline-offset-4 hover:decoration-shopink"
                >
                  Make your card now
                </Link>
                .
              </p>
            </div>
          </aside>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
