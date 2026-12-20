# CLAUDE.md

Guidance for Claude Code (and any developer) working in this repo: the CareInn
hospital dashboard (dashboard.careinn.com) and the Central Administration portal (`/admin`).

## Keep the documentation current — every change

The in-app **CareInn Documentation** page (`src/admin/pages/DocsPage.tsx`, admin →
Documentation) is the map developers and staff read. It must match the code.

When a change adds, renames, moves or removes a module, page or data flow, update
`DocsPage.tsx` in the **same commit**:

- **Module map** — one row per module, at the level it lives on (Central or Organization),
  named exactly as in the navigation, with one plain sentence on its purpose.
- **Sync lifecycle / Deployment statuses** — when how changes reach devices changes.
- **Backend status** — when an area moves off localStorage (say where it is stored now)
  or gains a backend TODO.

A change is not done until the documentation says what the code does.

## Design rules

Read and follow the project skills before touching UI:

- `.claude/skills/careinn-design-consistency` — reuse dashboard screens, no side drawers,
  no note banners, honest status (never show success the system didn't confirm).
- `.claude/skills/dashboard-table` — the one table pattern for every list page.

## Commands

- `npm run dev` — dev server
- `npx tsc --noEmit -p tsconfig.check.json` — type-check (existing TS2741 errors can be ignored)

## Moments → bedside terminals

- Moments are edited per hospital in the dashboard (Moments page) from card types made in
  admin → Moments Creator.
- On save, `src/moments/publish.ts` writes each site's moments to the Supabase table
  `moments_published` and sends a realtime `sync` broadcast on `careinn-moments:<site>`.
  Terminals refetch on that signal; there is no polling.
- Image links are published as public URLs only; links that only work on a local machine
  are dropped.

## Moments developer guide

- `docs/moments-spec/` holds the target design for Moments (not the demo): `GUIDE.md`, the
  machine files and `updates.json` (what changed in each version, newest first).
- After editing `GUIDE.md` or `updates.json`, run `node scripts/build-moments-guide.mjs` and
  commit the rebuilt `guide.html` with them. Admin → Documentation → Moments Developer Guide
  shows it.

## Git

- Work on your own branch; push it and `HEAD:main` only when asked.
- Never commit secrets, `.env*`, `keys/` or `.claude/launch.json`.
