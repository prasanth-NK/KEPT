import { companyLines } from "@/lib/brand";

/**
 * The company that runs Kept, on the terms and privacy pages. Shows only the
 * details that are set, and nothing at all when none are.
 */
export default function CompanyDetails() {
  const lines = companyLines();
  if (lines.length === 0) return null;

  return (
    <section>
      <h2 className="font-display text-[20px] font-medium leading-snug tracking-[-0.02em] text-shopink">
        Company details
      </h2>
      <p className="mt-2.5">
        {lines.map((line, index) => (
          <span key={line}>
            {index > 0 ? <br /> : null}
            {line}
          </span>
        ))}
      </p>
    </section>
  );
}
