// The product name lives here. Change it in one place.
export const brand = {
  name: "Kept.",
  displayName: "Kept",
  tagline: "The card your regulars keep.",
};

export function customerFacingName() {
  return brand.displayName;
}

/**
 * The one support address, from SUPPORT_EMAIL. Null when it is not set, so
 * pages, emails and wallet passes never show an address nobody reads.
 */
export function supportEmail(): string | null {
  return process.env.SUPPORT_EMAIL?.trim() || null;
}

/** Where people go for help when no support address is set. */
export const SUPPORT_PAGE_PATH = "/support";

export type CompanyDetails = {
  legalName: string | null;
  number: string | null;
  registeredAddress: string | null;
};

/**
 * Optional details of the company that runs Kept, from COMPANY_LEGAL_NAME,
 * COMPANY_NUMBER and COMPANY_REGISTERED_ADDRESS. Each is null when not set,
 * and public pages show nothing for it.
 */
export function companyDetails(): CompanyDetails {
  const read = (name: string) => process.env[name]?.trim() || null;
  return {
    legalName: read("COMPANY_LEGAL_NAME"),
    number: read("COMPANY_NUMBER"),
    registeredAddress: read("COMPANY_REGISTERED_ADDRESS"),
  };
}

/** The company details as short lines, empty when none are set. */
export function companyLines(): string[] {
  const company = companyDetails();
  return [
    company.legalName,
    company.number ? `Company number ${company.number}` : null,
    company.registeredAddress ? `Registered address: ${company.registeredAddress}` : null,
  ].filter((line): line is string => Boolean(line));
}
