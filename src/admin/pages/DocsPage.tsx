/**
 * CareInn Documentation — static in-app guide to the Central Administration portal.
 */
import type { ReactNode } from 'react';
import { BookOpen, ArrowRight } from 'lucide-react';
import { PageHeader, PageBody, Card, StatusBadge } from '../ui';

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto border border-gray-100 rounded-lg">
      <table className="w-full text-[13px]">
        <thead className="bg-[#F8FAFC] text-[#16274D]"><tr>{head.map(h => <th key={h} className="px-4 py-2 text-start font-semibold">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-gray-100 text-[#16274D]">
          {rows.map((r, i) => <tr key={i} className="align-top">{r.map((c, j) => <td key={j} className="px-4 py-2">{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

const P = ({ children }: { children: ReactNode }) => <p className="text-[14px] text-[#374151] leading-relaxed mb-3 last:mb-0">{children}</p>;

function Flow({ steps }: { steps: ReactNode[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-3">
      {steps.map((s, i) => (
        <span key={i} className="inline-flex items-center gap-2">
          {s}{i < steps.length - 1 && <ArrowRight size={14} className="text-gray-400 rtl:rotate-180" />}
        </span>
      ))}
    </div>
  );
}

const SECTIONS = [
  { id: 'modules', title: 'Module map' },
  { id: 'global', title: 'Global resources and assignments' },
  { id: 'config', title: 'Configuration hierarchy' },
  { id: 'sync', title: 'Sync lifecycle' },
  { id: 'deploy', title: 'Deployment statuses' },
  { id: 'backend', title: 'Backend status' },
];

export default function DocsPage() {
  return (
    <div className="h-full flex flex-col">
      <PageHeader icon={<BookOpen size={18} />} title="CareInn Documentation" subtitle="How the Central Administration portal is organized" />
      <PageBody>
        <div className="grid grid-cols-1 xl:grid-cols-[220px_1fr] gap-4 items-start">
          <nav aria-label="Contents" className="bg-white rounded-xl border border-gray-200 shadow-sm p-3 xl:sticky xl:top-0">
            <div className="text-[11px] uppercase tracking-wider text-[#6B7280] px-2 mb-1">Contents</div>
            {SECTIONS.map(s => (
              <button key={s.id} onClick={() => document.getElementById(`doc-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="block w-full text-start px-2 py-1.5 rounded-md text-[13px] text-[#16274D] hover:bg-[#4EBEE3]/10">{s.title}</button>
            ))}
          </nav>

          <div className="space-y-4 min-w-0">
            <div id="doc-modules"><Card title="Module map">
              <P>The portal has two levels. <b>Central administration</b> manages everything shared across hospitals. Each <b>organization workspace</b> (open a site from Sites) configures one hospital and only reads or writes that hospital's records.</P>
              <Table head={['Level', 'Module', 'Purpose']} rows={[
                ['Central', 'Performance Indicator', 'Fleet, license and content totals across organizations.'],
                ['Central', 'Sites', 'Each site has a tablet key (key icon; shown once, replaceable): tablets enter it in Settings → Site key and the server links them to the site. One site per hospital sign-in: Burjeel, Dallah, Saint Louis, Care Medical, Dr. Soliman Fakeeh (Jeddah) and IMC, plus CareInn Demo; Dr. Soliman Fakeeh Hospital Riyadh is a site of its own without a sign-in yet. The screen icon on a row opens that site\'s hospital dashboard (full-access account). Create organizations and open their workspaces. The city is picked from a list, which gives the site its country, coordinates and time zone for data APIs.'],
                ['Central', 'Device Inventory', 'All terminals, registration, organization assignment. A device put at a site here, or in the site\'s Devices, appears in that hospital\'s Device Manager (tablets in CareInn15, TVs and set-top boxes in CareTV), one by one or several at once: every change is also written to the shared device list (Supabase "devices"), which the tablets and TVs ask every minute, so a registered device moves to the new site by itself. Device types: bedside terminal, nurse station, TV, signage and set-top box; a box running CareInn TV reports itself and registers as a set-top box; a Samsung hospitality TV running CareInn TV for Samsung (com.careinn.tv.samsung) registers as a TV.'],
                ['Central', 'Asset Manager', 'Global apps, APKs, PDFs and web links, and the categories each is active in.'],
                ['Central', 'Channels, Templates & Themes, Third-Party Services', 'Global catalogs that organizations are assigned from. Third-Party Services → APIs: data CareInn calls (e.g. prayer times from Aladhan); add the endpoint with {site.lat}, {site.lng}, {date} and similar placeholders, Test it for a site, and click values in the response to make variables such as {data.timings.Isha}.'],
                ['Central', 'Moments Creator', 'Three sections: Card layouts (the design, started from a template or a blank design: a background image, video or colour with the title, subtitle, badge and action button dragged into place, saved as positions, not code, and previewed as a card and on the screen; plus the screens allowed, what hospitals may change, and whether hospitals may build their own recurring moments on it), Card list (a new card starts by choosing a card layout or making one, then sets its English and Arabic name, source: HIS event, External API, Third-party API, Recurring or One-time, text, timing, conditions and journey steps; in the list, select two or more cards and press Group to gather them under one row (open it to see its cards, Ungroup to split them); a Third-party API card shows around the time in a variable, starting minutes before, at or after it, with {countdown} reading “in 7 minutes”, “now”, “since 3 minutes”; the Prayer times group holds five cards, Fajr to Isha) and External APIs (systems that post their items to CareInn’s address, with field mapping). Published cards are available to every hospital. Two built-in layouts, Wallpapers and Screen saver, hold only full-screen images, each with a start and an end (a time or a prayer), with nothing drawn on them.'],
                ['Central', 'Store Manager / CareInn Installer', 'Software versions and deployments to devices. The CareTV tab lists the CareInn TV app (com.careinn.tv) for Android TV and set-top boxes.'],
                ['Central', 'On-Premise Services, Control Panel', 'Servers, global configuration defaults and portal controls.'],
                ['Central', 'Logs Manager, Web Visitors', 'Audit trail of every administrative action, and visits to the web portal.'],
                ['Central', 'Moments Developer Guide', 'The target design for building Moments, for the development team: the guide page with its version and what changed, the API reference, and the machine files (data shapes, API, messages, tables) to download. Read from docs/moments-spec, built into the page with node scripts/build-moments-guide.mjs; it describes the future system, not the demo.'],
                ['Organization', 'Workspace sections', 'Subscription, devices, content assignments, configuration overrides, patient display settings for one hospital. Users lists the people who can sign in to that site\'s dashboard: add one with an email and password, change a password or remove the login.'],
                ['Hospital dashboard', 'Control Panel → Staff', 'Doctors and nurses by the staff ID the hospital system sends, with photos; the bedside screens show these photos on care-team cards.'],
                ['Hospital dashboard', 'Site Configuration → Groupings', 'The hospital names its device groups (for example Kids, Adults, VIP); each tablet is in one, chosen here (the Devices count) or in CareInn15: both show the same value (careinn-device-overrides), and renaming or deleting a group updates its tablets. Moments can be limited to groups. Moved here from the admin site workspace.'],
                ['Hospital dashboard', 'Site Configuration → HIS Integration', 'O-sense tab: the site sets its O-sense feed URL and API key; the dashboard reads each HL7 message by number every 30 s (no direct HIS link) and lists them as a log. The newest admit, transfer or update for a room and bed gives that bed its patient; a discharge empties it. Mirth Connect tab: the server settings as before.'],
                ['Hospital dashboard', 'Device Manager → CareInn15', 'With the backend on, only real tablets (sample terminals on the hospital logins that have none yet): room, bed, building, floor, point of contact, group, tag and Active are saved per site (careinn-device-overrides); Patient shows the MRN O-sense has for that room and bed. Status: green online, red offline, yellow (!) needing attention, with the reason on hover (put at this site but not registered yet, not sending status, old version, or no room and bed).'],
                ['Hospital dashboard', 'Device Manager → CareTV', 'The TVs and set-top boxes put at this site: room, bed, building and floor (careinn-device-overrides, shown on the TV), app version, address and whether it is online (reported in the last 2.5 minutes). Open this hospital\'s TV shows the site\'s screens on tv.careinn.com.'],
                ['Hospital dashboard', 'Moments', 'Switch moments on or off; scheduled cards CareInn made appear in Schedule moments on their own and can be edited there; Add moment picks any card layout except Prayer, as a recurring moment (no designing) and continues to its text, image and schedule (days, with a start and an end time, and an optional soft chime once when it starts on the bedside screen; tick Only when to add a condition such as {gender} = M, written like the card conditions in Moments Creator, so the moment shows only while it is true and inside its time, days and dates); plan them as a list or by day, week or month, filtered by card, screen and status; the Backgrounds moment holds this hospital’s photos behind the TV home, each from a prayer, sunrise or a clock time to another, with an optional start and end date for the set (on its dates it shows instead of the set with no dates, e.g. for National Day), on a strip that shows the day’s coverage: at its start a photo comes in with the transition set there (Fade, 5 minutes at first, or None), a time with no photo keeps the one before it, and with the moment off the TV shows its built-in photo; each photo can carry a message and a second line in English and Arabic ({patientName}, {firstName} and {room} are filled in; with no name to show, screens say valued guest / ضيفنا العزيز), and left empty the TV keeps its usual greeting for the time of day; CareInn15 shows the same photo and message in its Moments card (Layout 5) whenever no moment is due, and the photo, darkened, behind the screen saver clock when the hospital has set no other screen saver, even when the photos are picked for the TV only (first a Screen saver moment, then the screen saver uploaded in Wallpaper, Configure, then this photo); Also use as the screen saver shows the same photos behind the screen saver clock, unless a Screen saver moment is on; under Where, pick the device types (CareInn15, TV, Signage) for Backgrounds, Wallpapers and Screen saver; limit a moment to device groups (none = every screen); upload images in two shapes, 16:9 (screen saver and TV) and 3:1 (Layout 5 home card), one or both; a missing shape uses the other, and an image of another shape opens a crop step where you pick the part to keep; click any hour to add a one-hour moment there, or a moment to edit it, and choose each moment’s colour (brand by default, accent, others or custom) and badge (card name, which the hospital can rename, today, event date or time) and priority (Critical, High, Medium, Low); Rotation sets how long each priority stays on screen (minutes, or Always on) and the quiet hours (start, end, or switched off; while on, no moments and no chime); actions can open the hospital’s saved services; saving updates the terminals right away. Wallpapers and Screen saver moments take images with a start and an end (a time or a prayer) and replace the home background and the screen saver at those times. A moment that has just started shows first on the bedside screen, at once and for its own rotation time, whatever the priority of the others (Always on included); then the rotation carries on. A moment limited to device groups shows only on tablets in those groups (set in Groupings / CareInn15); a tablet in no group shows only the every-screen moments, and the web version shows every moment. Screen schedule shows, for one bedside screen (or the web version) and one day, which moment is on screen minute by minute under these rules (new first, Always on, rotation times, quiet hours), and lists the moments that aren’t on a timetable and why.'],
                ['Hospital dashboard', 'Dashboard', 'The site at a glance: registered terminals (connected, activated, in use or on standby), time in use over the last 7 days, the latest events the terminals reported, the O-sense connection, and how many items each configuration page has saved. A site marked as having its own look (services/hospitalBrands.ts, dashboard; today BITS Arabia) sees the whole dashboard in its own logo, name, colours and Arabic font, taken from Identity Settings; other sites, the sign-in page and this admin portal keep CareInn\'s. Pages are still written in CareInn\'s colours: the build swaps them (theme/brandColors.ts, theme/DashboardLook.tsx).'],
                ['Hospital dashboard', 'News Feed', 'News for the patient screens, typed in English and Arabic or read from an RSS link. A site starts from samples, or from its own news when it has some in data/siteNews.ts (BITS Arabia: from bitsarabia.com). Kept in careinn_news_feeds.'],
                ['Hospital dashboard', 'Analytics', 'What the registered tablets really recorded: terminals online and time in use, TV channels, screens, patient services opened, apps and documents, by patient group or ward. Updates after the daily sync at 2:00 PM, or with Sync now.'],
                ['Hospital dashboard', 'Identity Settings', 'Tabs: Default applies to every platform; the CareInn15, CareTV and CareSign tabs override it on that platform only (a dot marks a tab that overrides something, Use default clears it). Each tab starts from how that platform looks today (CareTV: the hospital\'s TV design on tv.careinn.com). Saved per site and published with the moments as settings.identity (CareInn15), identity_tv and identity_sign. The hospital name, logos, background image, terms, brand colours and the English and Arabic fonts. The font list shows each font in its own typeface; Add font takes any Google font by name or the hospital\'s own font files, kept in the public Supabase storage folder moments-media. Every site starts from how its bedside screens look today (src/services/hospitalBrands.ts, copied from the bedside presets), and only what the hospital changes is saved. On the CareInn site, saving also sends the name, logos, background and fonts to its terminals with the moment settings (identity); colours are not sent, and other hospitals\' terminals keep their built-in look for now.'],
                ['Hospital dashboard', 'Hospital Profile', 'What patients see in About Us: categories (order, which terminals show them, active) and each category\'s English (required) and Arabic text with one required content type, as in the production dashboard: image (1000×1000 px recommended), video (an MP4 uploaded to the public Supabase folder moments-media, or a video or YouTube link), stream link, external link or PDF upload. Content saved before the type was required shows Needs content type. A new browser starts from CareInn\'s own About Us, the same as its bedside: Our Hospital (video), CareInn DNA, Services, Certifications, Participations and Clients, with the pictures served from public/profile/careinn/. Text and categories are kept in this browser (careinn_profile_*; backend TODO). Each saved change goes to the site\'s screens with the moment settings (profile), after picked images and PDFs are uploaded to moments-media: the TV\'s About us shows it (every hospital design, its own or CareInn\'s), and a site with a profile is published even before it has moments; the bedside About Us does not read it yet. Hospitals with an About Us on their bedside (Burjeel, Care Medical, Dallah, Fakeeh Jeddah and Riyadh, IMC, Andalusia) start from it (src/data/hospitalProfiles.json), and it is also what their screens get until they save their own.'],
                ['Hospital dashboard', 'Channels', 'Channel Types and Channels Manager: each channel\'s logo, English and Arabic name, type and link (udp://@224.x.x.x:port on the hospital network, or an http(s) / HLS link), in the order set with Order Channels. A new browser starts from CareInn\'s own 22 free-to-air channels, with logos served from public/channels/careinn/. Kept in this browser (careinn_channels, careinn_channel_types; backend TODO). Each saved change goes to the site\'s screens with the moment settings (channels): the CareInn TV apps (Samsung Tizen first) read their channel list from it. Every hospital follows CareInn\'s channels until it changes the list; CareInn\'s own list is always published.'],
                ['Hospital dashboard', 'Wallpaper', 'Images for the patient screen; several can be Default and rotate. On CareInn terminals they show in the greeting card (the home background comes from Identity Settings). Configure sets the slideshow timer (10 seconds unless changed) and whether the clock and the Moments show on the screen saver. Saving publishes to the terminals with the moments.'],
              ]} />
            </Card></div>

            <div id="doc-global"><Card title="Global resources and organization assignments">
              <P>Assets, channels, templates, third-party services and software versions exist <b>once</b>, globally. An organization uses them through an <b>assignment</b> that can be switched on or off for that organization.</P>
              <P>Removing an assignment never deletes the global record. Deleting a global record that is still assigned to organizations is blocked, or requires an explicit confirmation that shows how many organizations are affected.</P>
              <P>Groups, servers and configuration overrides belong to a single organization. Moving a device to another organization clears its group memberships for that reason.</P>
            </Card></div>

            <div id="doc-config"><Card title="Configuration hierarchy">
              <Flow steps={[<StatusBadge tone="navy">Global default</StatusBadge>, <StatusBadge tone="blue">Organization</StatusBadge>, <StatusBadge tone="blue">Group</StatusBadge>, <StatusBadge tone="green">Device</StatusBadge>]} />
              <P>Each setting resolves from the most specific level that has a value. A device override wins over its group, a group over its organization, and an organization over the global default set in Control Panel.</P>
              <P>Changing a global default only affects organizations that have not overridden that setting.</P>
            </Card></div>

            <div id="doc-sync"><Card title="Sync lifecycle">
              <Flow steps={[<StatusBadge tone="gray">Saved</StatusBadge>, <StatusBadge tone="amber">Pending</StatusBadge>, <StatusBadge tone="blue">Delivered</StatusBadge>, <StatusBadge tone="green">Applied</StatusBadge>]} />
              <Table head={['State', 'Meaning']} rows={[
                [<StatusBadge tone="gray">Saved</StatusBadge>, 'The change is stored in the portal.'],
                [<StatusBadge tone="amber">Pending</StatusBadge>, 'Waiting for the device to connect and fetch it.'],
                [<StatusBadge tone="blue">Delivered</StatusBadge>, 'The device received the change.'],
                [<StatusBadge tone="green">Applied</StatusBadge>, 'The device confirmed it is running with the change.'],
                [<StatusBadge tone="red">Failed</StatusBadge>, 'The device reported an error while applying it.'],
              ]} />
              <P>Only a device can move a change past Pending. The portal never marks a change as delivered or applied on its own.</P>
            </Card></div>

            <div id="doc-deploy"><Card title="Deployment statuses">
              <Table head={['Status', 'Meaning']} rows={[
                [<StatusBadge tone="gray">Pending</StatusBadge>, 'Deployment created, not yet sent to the device.'],
                [<StatusBadge tone="gray">Queued</StatusBadge>, 'Scheduled or waiting its turn (pilot first, then the rest).'],
                [<StatusBadge tone="amber">Waiting connection</StatusBadge>, 'The device is offline; it will receive the update when it reconnects.'],
                [<StatusBadge tone="blue">Downloading</StatusBadge>, 'The device reported it is downloading the package.'],
                [<StatusBadge tone="blue">Installing</StatusBadge>, 'The device reported it is installing.'],
                [<StatusBadge tone="green">Successful</StatusBadge>, 'The device reported the new version is running.'],
                [<StatusBadge tone="red">Failed</StatusBadge>, 'The device reported an error; see the detail.'],
                [<StatusBadge tone="gray">Cancelled</StatusBadge>, 'Cancelled by an administrator before it completed.'],
              ]} />
            </Card></div>

            <div id="doc-backend"><Card title="Backend status">
              <P>With the backend switched on (VITE_DASHBOARD_BACKEND=supabase), people sign in with their Supabase account and everything the dashboard and this portal save is kept in the Supabase table dashboard_state (supabase/sql/dashboard_backend.sql): the admin portal and the Moments catalog as one shared copy, every other page per site. Data loads at sign-in, each save is uploaded, and changes by others show a Reload prompt. Site logins are added in Sites → a site → Users; the first ones, admin@&lt;site&gt;.com, were made with scripts/create-site-accounts.mjs. admin@careinn.com has full access. Without the switch the app keeps its local demo login and stores data in this browser only. Uploaded APK files stay in the browser (IndexedDB). Moments settings are merged per hospital when saved, so an old open dashboard cannot remove another hospital&apos;s About Us or channels. When one tab opens another site or signs out, the other tabs stop saving and reload.</P>
              <Table head={['Area', 'Current storage', 'TODO(backend)']} rows={[
                ['TV and set-top box status and place', <StatusBadge tone="green">Supabase</StatusBadge>, 'The TV shows the site the box is registered to (device_place → site): Dr. Sulaiman Al Habib (hmg), Dallah, PNU (KAAUH), Fakeeh Jeddah and Riyadh, Andalusia, BITS Arabia and CareInn have TV designs of their own; the other sites show the CareInn design in their bedside look. Every site plays CareInn\'s channels until it has its own, and a site with nothing published shows CareInn\'s moments. The CareInn TV app (com.careinn.tv, and com.careinn.tv.samsung on Samsung hospitality TVs) adds itself to the device registry ("devices") every minute; it keeps no live connection, so admin counts a box seen in the last 2.5 minutes as online. Once registered, the TV asks device_place (supabase/sql/tablet_api.sql) every minute for its room and bed: what staff set in CareInn15 (careinn-device-overrides of its site), else admin → Device Inventory. TODO: patient name on the TV from the O-sense patient in that room and bed.'],
                ['Tablet status and usage', <StatusBadge tone="green">Supabase</StatusBadge>, 'Tablets call tablet_handshake / tablet_heartbeat / tablet_upload_usage (supabase/sql/tablet_api.sql) with their site key. Live: online (seen in the last 90 s), active or standby, admitted, first patient login. Usage: exact open/close times of Android apps (Android usage log), CareInn screens, TV channels and PDFs, uploaded every day at 14:00 on the tablet\'s clock (as soon as it is back, if it was off or offline then) and when Sync is pressed in the device popup or Sync now in Analytics. Analytics and the Dashboard home are worked out from these rows in the browser. TODO(backend): notifications are not delivered to tablets yet, and uptime and an activity log of dashboard changes are not recorded, so the Dashboard shows none of them. Tablets register themselves: on first open a tablet appears in Device Inventory as detected; once marked Registered, the server hands it that site key (the same key as the dashboard API Key page), whatever hospital is chosen on the tablet. With the backend on, CareInn15 lists only real tablets (reporting, or registered in admin → Devices). Exception: the hospital logins that have no tablets yet (Burjeel, Dallah, SLH, Care Medical, Fakeeh, IMC) show sample terminals and usage on the Dashboard, Performance, Analytics and CareInn15, marked Sample data; they are made in the browser and never saved (src/usage/sample.tsx). Take a site out of SAMPLE_SITES when it goes live. The CareInn login is always real. TODO: move these calls to the REST API; site-wide usage on the dashboard home; add up Analytics on the server once sites have many tablets.'],
                ['O-sense patient feed', <StatusBadge tone="amber">Read in the browser</StatusBadge>, 'The dashboard polls O-sense only while it is open, and keeps the last 300 messages per site. TODO(backend): poll server-side and store messages in a table.'],
                ['Sign-in and saved data', <StatusBadge tone="amber">Supabase (when switched on)</StatusBadge>, 'Whole saved items, last save wins: two people editing the same page at once can overwrite each other. TODO: per-record tables and API checks; keep hospitals out of the shared Moments catalog.'],
                ['Organizations & subscriptions', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'CRUD API with unique code checks and license enforcement.'],
                ['Device inventory', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'Device registration, heartbeats (online/last seen) and reassignment API.'],
                ['Assets, categories, channels, templates', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'Global catalog + organization assignment tables, file storage for uploads.'],
                ['Third-party services', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'Secret store for credentials; server-side connection tests.'],
                ['Data APIs (prayer times)', <StatusBadge tone="amber">Browser + Supabase</StatusBadge>, 'API definitions are in this browser; fetched values (7 days ahead per site) are published to Supabase with the moments. The dashboard refreshes them once a day while open and on publish. TODO: deploy supabase/functions/refresh-apis and schedule it with supabase/sql/refresh_apis_cron.sql for the 00:05 nightly refresh; build the moments-webhook function for External APIs that post to CareInn.'],
                ['Software & deployments', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'APK storage and a device bridge that reports deployment progress.'],
                ['Configuration & sync', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'Config resolution service and device acknowledgments for sync states.'],
                ['Servers / on-premise services', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'Health checks run from the backend.'],
                ['Site logins (site → Users)', <StatusBadge tone="green">Supabase</StatusBadge>, 'Real sign-in accounts in Supabase Auth, made by the function supabase/functions/site-users, which only a full-access account can call. Each login opens its own site only. Passwords are sent once and never kept in the dashboard. TODO(backend): several roles per site; every login has full access to its site today.'],
                ['Users & roles (Control Panel)', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'Identity provider, invitations and server-side permission checks.'],
                ['Moments (published to terminals)', <StatusBadge tone="green">Supabase</StatusBadge>, 'Images and videos picked for a moment are uploaded when they are picked, and the moment keeps only their link; any file still kept inside a moment, in the dashboard build or on the editor computer is uploaded at publish. The dashboard publishes only while someone is signed in, so a signed-out browser never sends its sample moments. Both go to the public Supabase storage folder moments-media (supabase/sql/moments_media.sql). Card layouts, cards, APIs, hospital edits and Staff photos are still in localStorage; move them to the backend. Hospital-system values follow the O-Sense CareInn payload (docs/osense-hl7-analysis.md). Wallpapers and Screen saver images go out by the device type picked: timed_images (CareInn15), timed_images_tv (TV, with fade_min) and timed_images_sign (Signage; no signage player reads it yet); each image goes with its title and subtitle; the lists carry each set\'s start_date and end_date), so each device shows only what was picked for it; images also used as the screen saver go out a second time as a screen-saver set; the Wallpaper page settings and images go out with the moment settings.'],
                ['Audit log', <StatusBadge tone="amber">Demo / localStorage</StatusBadge>, 'Append-only audit storage written by the backend.'],
              ]} />
            </Card></div>
          </div>
        </div>
      </PageBody>
    </div>
  );
}
