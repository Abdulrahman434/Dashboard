---
name: careinn-design-consistency
description: Binding design and behavior rules for every screen in this repo — the hospital dashboard (dashboard.careinn.com) and the /admin portal. Use whenever adding or changing any page, table, form, dialog, edit flow, icon/logo field or tab, in either the dashboard or src/admin, so all sections look and behave the same.
---

# CareInn design consistency (dashboard + /admin)

These rules are strict. Apply them to every section of the dashboard and the admin portal. If a request seems to need something different, ask first.

## 1. Reuse, don't reinvent
- Before building a screen, find the matching dashboard screen in `src/components` and **mount it or copy its layout**. Examples:
  - Channels → `ChannelsPage` (Channel Types / Channels Manager)
  - Add asset → Assets Hub "Add New Asset" modal in `ContentLibraryPage`
  - Icons → `IconPickerDialog` + `ItemIcon` from `src/components/caresuite`
  - Users / user roles → `UsersPage` + `UserRolesPage` (admin Control Panel)
- Use the same tokens: `#4EBEE3` primary, `#16274D` navy, Poppins, `PillTabs` for tabs, white rounded cards, the shared `DataTable` in admin.

## 2. No side drawers
- **Never** use a slide-in side panel for add or edit.
- Edit **inline**: double-click a text cell to type (Enter / click away saves, Esc cancels); a selectable cell opens a select or a checklist popover.
- Larger forms open as a **centered popup** (`Modal`, or `FormDrawer`, which renders as a centered popup).

## 3. Lean tables
- Show only the columns the user needs. Do not add technical columns such as codes, channels, min versions, secrets, raw file paths or enable toggles when another column already covers them (e.g. "Organizations" instead of "Enabled").
- One action per purpose in the row. Don't duplicate an action that a cell already offers (e.g. the Organizations count opens assignment, so no extra org icon).

## 4. No explanatory banners
- No info or "note" banners on pages or in add/edit dialogs. Put short guidance in a tooltip or placeholder only when it's essential.

## 5. Logos and icons
- A logo/icon field offers: **upload image** (PNG/JPG/WebP) **or choose icon** (`IconPickerDialog`: library + Upload SVG).
- Store as `icon:<lucide-name>`, an SVG data URL (drawn with `ItemIcon` as a mask in brand cyan), or an image URL.

## 6. Honest behavior
- Never show success the system didn't confirm (deployments, device acks, connection tests).
- Secrets are write-only and are never shown in tables.
- **Sites (organizations) are never deleted.** Offer Hide / Show only (eye icon, with Undo); hidden sites keep all licenses, devices and settings and appear behind a "Show hidden (n)" toggle.
- Rows offer **Download** (never an upload button in the row). Download returns the real file; if it isn't on the server, say so — never fake a download. Uploading happens only in the Add dialog.

## 7. Bilingual
- Names are entered as English + Arabic (RTL input) wherever content is shown on devices.

## Checklist before finishing a UI change
- [ ] Matches an existing dashboard screen's layout and behavior
- [ ] No side drawer; inline or centered popup only
- [ ] Only the requested columns; no notes/banners
- [ ] Icon fields use the shared picker
- [ ] Checked in the browser
