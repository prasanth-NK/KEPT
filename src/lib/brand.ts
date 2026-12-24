// The product name lives here. Change it in one place.
export const brand = {
  name: "Kept.",
  displayName: "Kept",
  tagline: "The card your regulars keep.",
};

export function customerFacingName() {
  return brand.displayName;
}

/** Shown on test sites until SUPPORT_EMAIL is set. A reserved domain, so nobody receives it. */
export const DEMO_SUPPORT_EMAIL = "support@example.com";

/** True on an Amplify site other than production, such as preview or a pull request copy. */
function isTestSite() {
  const environment = process.env.AMPLIFY_ENVIRONMENT_NAME?.trim();
  return Boolean(environment) && environment !== "production";
}

/** True while a test site shows the demo address because SUPPORT_EMAIL is not set. */
export function usesDemoSupportEmail() {
  return !process.env.SUPPORT_EMAIL?.trim() && isTestSite();
}

/**
 * The one support address, from SUPPORT_EMAIL. When it is not set, test sites
 * show a demo address. Everywhere else it is null, so production never shows
 * an address nobody reads.
 */
export function supportEmail(): string | null {
  return process.env.SUPPORT_EMAIL?.trim() || (usesDemoSupportEmail() ? DEMO_SUPPORT_EMAIL : null);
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
