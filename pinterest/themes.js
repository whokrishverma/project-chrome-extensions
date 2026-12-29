// Theme list shared by the page script and the popup.
// kind: none = Pinterest as it is (Light), dark-exact = inverted page with exact red (Dark).
const THEMES = [
  { id: "default", name: "Light", kind: "none",       swatch: ["#ffffff", "#e60023"] },
  { id: "dark",    name: "Dark",  kind: "dark-exact", swatch: ["#121212", "#e60122"] }
];

// Colour filter for the exact-red Dark theme (found numerically):
//  - greys are inverted (white -> black), so the page is dark
//  - Pinterest's red #D32D2F becomes exactly #E60122, and blue stays blue (focus rings)
//  - PS_INV is the exact inverse, applied to pins/photos so they look normal
const PS_F   = "0.12760 -0.53719 -0.59040 0 1 -1.24740 1.21281 -0.96540 0 1 -1.05952 0.11905 -0.05952 0 1 0 0 0 1 0";
const PS_INV = "-0.03637 0.08702 -1.05065 0 1 -0.80725 0.53878 -0.73154 0 1 -0.96713 -0.47142 0.43854 0 1 0 0 0 1 0";
const PS_RED_SOURCE = "#D32D2F"; // every Pinterest red is set to this, which the filter turns into #E60122

function buildThemeCSS(theme) {
  if (!theme || theme.kind === "none") return "";
  const IMG = 'img, video, canvas, picture, iframe, [style*="background-image"]:not(:has(img))';

  if (theme.kind === "dark-exact") {
    return `
      html { filter: url(#ps-dark) !important; }
      /* Canvas behind/after the page (overscroll area) must be black. It is not
         touched by the page filter, so set the final colour directly. */
      html { background: #000 !important; }
      /* The page filter also turns the empty page area (where nothing paints a background)
         into its opposite. Paint the body white BEFORE the filter so that area ends up black
         instead of white. */
      body { background-color: #fff !important; min-height: 100vh !important; }
      /* Viewport scrollbar is outside the filter: give it its final dark colours.
         Inner scrollers sit inside the filter, so they get the pre-filter (light) colours. */
      html { scrollbar-color: #5c5c5c #000000 !important; }
      body { scrollbar-color: #a3a3a3 #ffffff !important; }
      /* hover/dim layers found by the extension: translucent black -> translucent white before the filter */
      [data-ps-scrim~="self"] { filter: invert(1) !important; }
      [data-ps-dim] { background-color: rgba(255,255,255,var(--ps-a, 0.4)) !important; }
      [data-ps-scrim~="before"]::before { filter: invert(1) !important; }
      [data-ps-scrim~="after"]::after { filter: invert(1) !important; }
      ${IMG} { filter: url(#ps-dark-inv) !important; }
      /* text on red buttons: the filter inverts it, so use black to get white */
      [data-ps-redbg], [data-ps-redbg] * { color: #000 !important; }
      [data-ps-redbg] :is(img, video, canvas, picture) { filter: none !important; }
    `;
  }
  return "";
}
