/**
 * Survey Manager → the Feedback button on the hospital's screens (CareInn15 and CareTV).
 *
 * Every saved change is copied into the site's moments settings as `feedback`, so it goes out with the next
 * moments publish (Supabase "moments_published", then a Realtime "sync"; see moments/publish.ts). Screens read
 * `payload.settings.feedback`: the active options in patient order, each survey with its questions and answers, how
 * soon a survey may be answered again, and the thank-you and complaint cards (Thanks & Complaints).
 *
 * Icons and images picked in this browser are uploaded to public storage first, and the saved option is switched
 * to the public link. What patients send comes back in the table "patient_feedback" (services/patientFeedback.ts).
 */
import { useEffect, useRef } from 'react';
import { toast } from 'sonner@2.0.3';
import { loadOptions, saveOptions, type FeedbackOption } from '../components/feedback/feedbackOptions';
import { loadSurveys, type Survey } from '../components/feedback/surveys';
// the store first: it and publish.ts import each other, and the store must load first
import { currentHospitalId, getMomentsDb, settingsFor, updateMoments } from '../moments/store';
import { uploadMedia } from '../moments/publish';
import { addStayOnce, defaultFeedback, firstOptions, loadRules, saveRules, screenOptions, type FeedbackRules, type ScreenFeedback } from './feedbackDefaults';

export type { ScreenFeedback } from './feedbackDefaults';

const isData = (u?: string) => !!u && u.startsWith('data:');
const plain = ({ options, every_hours, thanks, complaints }: ScreenFeedback) => JSON.stringify({ options, every_hours, thanks, complaints });

/** Uploads files still kept in this browser. `failed`: one of them could not be sent. */
async function uploadPicked(options: FeedbackOption[]): Promise<{ options: FeedbackOption[]; changed: boolean; failed: boolean }> {
  let changed = false, failed = false;
  const out: FeedbackOption[] = [];
  for (const o of options) {
    const next = { ...o };
    for (const k of ['icon', 'imageEn', 'imageAr'] as const) {
      if (!isData(next[k])) continue;
      const url = await uploadMedia(next[k]!).catch(() => next[k]!);
      if (isData(url)) failed = failed || o.status === 'Active'; else { next[k] = url; changed = true; }
    }
    out.push(next);
  }
  return { options: out, changed, failed };
}

/** Copies the active options into this site's settings (published with its moments). */
function publishFeedback(options: FeedbackOption[], surveys: Survey[]): void {
  const site = currentHospitalId();
  const next: ScreenFeedback = { updated_at: new Date().toISOString(), options: screenOptions(options, surveys), ...loadRules() };
  if (plain(settingsFor(getMomentsDb(), site).feedback ?? defaultFeedback()) === plain(next)) return;
  updateMoments((d) => {
    let s = d.settings.find((x) => x.hospital_id === site);
    if (!s) { s = settingsFor(d, site); d.settings.push(s); }
    s.feedback = next;
  });
}

/** A change on Thanks & Complaints, or of how soon a survey may be answered again. */
export function setRules(patch: Partial<FeedbackRules>): FeedbackRules {
  const next = { ...loadRules(), ...patch };
  saveRules(next);
  publishFeedback(loadOptions() ?? firstOptions(), loadSurveys());
  return next;
}

/** What was saved before the screens read it, sent once when the dashboard opens. */
export async function publishSavedFeedback(): Promise<void> {
  addStayOnce();
  const options = loadOptions();
  if (!options) return;
  const up = await uploadPicked(options);
  if (up.changed) saveOptions(up.options);
  publishFeedback(up.options, loadSurveys());
}

/** While Survey Manager is open: send every saved change to the screens. */
export function useFeedbackToScreens(options: FeedbackOption[], surveys: Survey[], setOptions: (o: FeedbackOption[]) => void): void {
  const warned = useRef(false);
  useEffect(() => {
    let off = false;
    const t = setTimeout(async () => {
      const up = await uploadPicked(options);
      if (off) return;
      publishFeedback(up.options, surveys);
      if (up.changed) setOptions(up.options);
      if (up.failed && !warned.current) {
        warned.current = true;
        toast.error('An image was not sent to the screens', { description: 'It could not be uploaded. Sign in and save it again.' });
      }
    }, 600);
    return () => { off = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, surveys]);
}
