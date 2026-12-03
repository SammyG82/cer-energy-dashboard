// TODO (handoff): update SITE_ORIGIN when transferring the repo to the UCSD Center for Energy Research GitHub org
// (see CLAUDE.md "Bring up to Groupmates").
// Drives the OpenGraph URL in layout.tsx, robots.txt, and sitemap.xml — change here and everything updates.
export const SITE_ORIGIN = "https://cer-energy-dashboard.vercel.app"; // UNCONFIRMED — verify against the actual Vercel-assigned domain after import, update if different.

// Single source of truth for the oil trade dataset's display name, referenced in
// chart source captions and the footer. Callers prefix "IEA" or spell out
// "International Energy Agency (IEA)" themselves, since each site does so differently.
export const OIL_TRADE_DATABASE_NAME = "Oil Trade Database";
