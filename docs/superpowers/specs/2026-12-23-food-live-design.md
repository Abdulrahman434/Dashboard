# Food Management, live: one food list for all sites, real orders in the Kitchen

2026-12-23 · Branch `feat/live-meals`, on top of `feat/live-requests`

## Why

Meals are ordered on the TV (next: from the patient's own phone, by scanning a small QR on the TV). Today the
dashboard's Food Management forgets everything on a page reload, its Kitchen shows made-up orders, and the TV has its
own sample menu. So an order has nowhere to go. This makes the dashboard side real first.

## Goals

1. **One food list, made once.** Dishes, reference lists, menu sets and the ordering window are saved on the server and
   used by every site. Changed in admin → Food Management, or in a hospital's dashboard by a full-access account.
2. **Real orders.** An order from a registered TV, tablet or a phone linked to a TV, or typed by staff in Patient Kiosk,
   is saved with its site, room and bed and appears in that site's Kitchen at once. The kitchen's status goes back to the screen.
3. **Honest pages.** The Kitchen shows real orders. The made-up ones stay behind the "Sample data" switch CareSuite
   already has. An unknown allergy or patient is called unknown, never "none".

## Not now

- A site's own list, or a site leaving out a dish. The table already has a row per site for it; there are no pages yet.
- The TV and phone screens themselves (next step; they use the functions below).
- Allergies and diet from the hospital system. Until then an order carries the diet the screen shows.
- Moving or cancelling a meal when its patient changes bed or leaves. Orders stay with the bed they were made from.

## Approaches

| | | |
|---|---|---|
| **A. Own table, one row for all sites** (chosen) | `food_library`, row `*`. Only a full-access account can write it: the server checks. A version number stops two open dashboards from overwriting each other. | One more SQL script. |
| B. The shared dashboard data (`dashboard_state`, central) | No new table. | Any site account can write it, and a change from the same account in another browser is ignored, so dishes could be lost silently. |
| C. A copy per site, like the services | Sites can differ at once. | The same dish typed in every site: what we were asked to avoid. |

## How it works

**`food_library`** (`site` = `*` for all sites, or one site later): `data` = the whole list as the pages use it;
`menu` = the same, prepared for the screens; `version`. Both are written together, so a screen never disagrees with
the dashboard. A write names the version it started from; if someone saved in between, nothing is overwritten: the
newer list is loaded and the user is told to repeat the last change.
Screens may read `menu` only. A site's own row, when it exists, wins over `*`.

**`menu`**: the published set only. Ids do not change when a name does. Names in English and Arabic, calories, photo
links, allergens, meal times, the ordering window, and per diet, meal and weekday the sections with their dishes and
how many may be chosen. A dish or section switched off disappears from the screens at once.

**`meal_orders`**: one row per person (patient or companion), meal and day. Number, site, room, bed, MRN, source
(`tv`, `bedside`, `dashboard`), `by_phone`, diet, lines (names as they were when ordered), status
`Submitted → Printed → Delivered`, history.

**Device functions** (site key + serial, registered devices only, as for service requests):
- `meal_orders_list`: this bed's meals from today on, for the patient in the bed now.
- `meal_order_place`: checks the ordering window, the menu of that day and diet, and how many are chosen per section,
  then saves. Sent again with the same id = the same order. Ordering the same meal again replaces it until the kitchen
  has printed it (only if "allow edits" is on).

A screen never receives an MRN or a patient name. A phone never calls the server: the TV does.

**Dashboard**: `foodData.ts` (rules, no browser), `foodStore.ts` (the open list and saving it), `mealOrders.ts` (live
orders). The pages keep calling `useFood()` / `updateFood()`; the store sends what changed to the right place.

## The starting list

The dashboard's 39 dishes plus the TV's own ones with their photos and calories, and one published set, "Standard week".
Calories and allergens are samples: a dietitian must check them before real patients order.

## Done when

- A dish added in one dashboard shows in another site's dashboard without a reload, and survives one.
- A site account sees the list but cannot change it, also not by calling the server directly.
- An order placed with the device function shows in that site's Kitchen within seconds, not in another site's.
- Late, unknown, too many or switched-off dishes are refused by the server.
- Sample data never reaches the server. `npm test`, the type-check and the SQL tests pass.
