# Device remote control — proof of concept (Supabase)

**Goal:** prove that the admin portal can see a device live and control it immediately, using a free Supabase project.

## How it works
- Each site gets one Supabase Realtime channel, `careinn-devices:<siteId>`. No database tables are needed.
- **Presence:** each device announces its serial number, app, version, volume, brightness, IP and Cloud/Local mode, and repeats this every 15 s.
  - In Live Assets, a device on the channel shows **Online** with a real **Last seen**.
- **Commands:** the admin popup sends `command` messages and the device answers with `result` messages.
  - Supported: screenshot, reload content, restart app, clear cache, reboot, volume, brightness.
  - Each command waits up to 20 s for the device's answer, then reports "timed out".
  - Screenshots appear inside the popup.
- **Device simulator** at `/device-sim?org=org-demo&serial=SN557P`: a page that behaves like a bedside terminal. Open it in another tab or on a phone.

## Files
- `src/admin/lib/deviceLink.ts`: the channel. The admin side uses `useLiveDevices` and `sendCommand`; the device side uses `connectDevice`.
- `src/admin/DeviceSimulator.tsx`: the simulated device.
- `src/admin/org/tabs/devices/LiveAssets.tsx`: the live status and the remote-control popup.

## Setup (one time)
1. Create a free account at supabase.com and a new project (any region near Saudi Arabia, such as Frankfurt or Mumbai).
2. Open **Project Settings → API** and copy the **Project URL** and the **anon / publishable key**.
3. Create `dashboard/.env.local`. It is git-ignored, so it never reaches GitHub.
   ```
   VITE_POC_SUPABASE_URL=https://<project>.supabase.co
   VITE_POC_SUPABASE_ANON_KEY=<anon key>
   ```
4. Restart the dev server. For dashboard.careinn.com, add the same two variables in the Vercel project settings.

## Demo
1. Open `/device-sim?serial=SN557P` in one tab.
2. In the admin portal, go to **Sites → CareInn Demo → Devices → Live Assets**. SN557P shows Online with a live Last seen.
3. Click the remote-control icon, then:
   - move the volume slider: the simulator changes,
   - take a screenshot: the image appears in the popup,
   - reboot: the simulator shows "Rebooting…".

## Limits of the POC (to fix in the real version)
- Anyone with the anon key can join a channel. The real version needs a separate token per device and admin sign-in.
- Commands are not stored. A device that is offline misses them; the popup still says "queued" for offline devices, but nothing is delivered later. The real version needs a commands table.
- The screenshot is drawn by the simulator. Real capture needs system-level rights on the Barco terminal (to be confirmed).
- Use demo devices only. No real patient screens.
- A free Supabase project pauses after 7 days with no activity. Resume it from the Supabase dashboard.

## Next step after the POC
Add the same `connectDevice` handler to the Android kiosk app, so a real terminal joins the channel through its WebView bridge.

## Update — device registry and web visitors
- **Tables:** `docs/supabase-poc.sql` (already run on the careinn-device-poc project) creates `devices` and `visits` and the `visit_summary()` function.
- **Only the APK reports.** The bedside app (CT repo, `src/app/lib/remoteLink.ts`) starts the link only inside the CareInn APK. For a browser test, open it with `?remote-test=<serial>`.
- **Detected devices.** On connect, each APK device upserts its serial, model, manufacturer, IP, app and UI version into `devices` with status `detected`. **Register Assets** lists these under "Detected devices" with **Register** and **Ignore**.
- **Web visitors.** The bedside app (`src/app/lib/visitLog.ts`) logs one row per browser session: country, city and network from ipwho.is, plus IP, browser and page. It never logs on localhost unless `?visit-test` is added.
  - The admin page **Monitoring & Logs → Web Visitors** shows visitors, visits, countries, visits per day, and a list by country, city and network.
  - IPs are not shown in the portal. Open them in Supabase → Table editor → `visits`.
- **Privacy:** visitor IPs are personal data. Add a short privacy notice to the public site before going live.
