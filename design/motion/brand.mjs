// Single source of truth for brand name & logo mark.
// Kept's name may change before launch; updating this file updates every mockup.
export const BRAND = {
  name: "Kept.",
  mark(small = false) {
    return `<span class="kept-mark${small ? " kept-mark-sm" : ""}" aria-hidden="true"></span>`;
  },
  wordmark(small = false) {
    return `<span class="kept-brand"${small ? ' style="font-size:18px;"' : ""}>${this.mark(small)}<span>${this.name}</span></span>`;
  },
};
