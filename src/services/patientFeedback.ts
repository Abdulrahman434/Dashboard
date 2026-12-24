/**
 * What patients send from the Feedback button of their screen, live: the Supabase table "patient_feedback"
 * (supabase/sql/feedback.sql): answers to a survey, thank-you cards and complaints. Written only by the site's registered
 * screens; the dashboard reads it and marks cards as handled.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { toast } from 'sonner@2.0.3';
import { backendOn, currentSiteId, getAccess, supabase } from '../backend/sync';
import { placeLabel } from './careSuiteService';
import type { LiveStatus } from './serviceRequests';

const TABLE = 'patient_feedback';
/** The longest report is 90 days, compared with the 90 before it. */
const DAYS = 180;
const PAGE = 1000;
const KEEP = 10000;

export type FeedbackKind = 'survey' | 'thanks' | 'complaint';
export const FEEDBACK_STATUSES = ['New', 'In progress', 'Closed'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export interface FeedbackAnswer {
  questionEn: string; questionAr: string; textEn: string; textAr: string;
  /** The answer's place among "of" answers, the lowest first. */
  n: number; of: number;
  /** The same from 1 (lowest) to 5. */
  score: number;
}
export interface FeedbackEntry {
  id: string; no: number; kind: FeedbackKind;
  /** A survey: its id in the published list. A card: the topic. */
  optionId: string; nameEn: string; nameAr: string;
  room: string; place: string; mrn: string;
  /** The screen it came from, and whether the patient answered on their own phone. */
  source: 'bedside' | 'tv'; byPhone: boolean;
  answers: FeedbackAnswer[]; score: number; note: string;
  status: FeedbackStatus; statusAt: number; statusBy: string; createdAt: number;
}
export const SENT_FROM = { bedside: 'Bedside screen', tv: 'TV', phone: 'Phone' } as const;
export const sentFrom = (e: Pick<FeedbackEntry, 'source' | 'byPhone'>) => SENT_FROM[e.byPhone ? 'phone' : e.source];

interface Row {
  id: string; no: number; kind: FeedbackKind; option_id: string; name_en: string; name_ar: string; place: string; room: string; bed: string; mrn: string;
  source: 'bedside' | 'tv'; by_phone: boolean; answers: { q_en: string; q_ar: string; a_en: string; a_ar: string; n: number; of: number }[];
  score: number | string | null; note: string; status: FeedbackStatus; status_at: string; status_by: string | null; created_at: string;
}
const fromRow = (r: Row): FeedbackEntry => ({
  id: r.id, no: r.no, kind: r.kind, optionId: r.option_id, nameEn: r.name_en, nameAr: r.name_ar, room: placeLabel(r.room, r.bed), place: r.place, mrn: r.mrn,
  source: r.source, byPhone: r.by_phone, score: Number(r.score ?? 0), note: r.note, status: r.status, statusAt: Date.parse(r.status_at), statusBy: r.status_by ?? '',
  createdAt: Date.parse(r.created_at),
  answers: (r.answers ?? []).map((a) => ({ questionEn: a.q_en, questionAr: a.q_ar, textEn: a.a_en, textAr: a.a_ar, n: a.n, of: a.of, score: a.of > 1 ? 1 + (4 * (a.n - 1)) / (a.of - 1) : 5 })),
});

export interface FeedbackData { rows: FeedbackEntry[]; status: LiveStatus; error: string | null }
let data: FeedbackData = { rows: [], status: backendOn ? 'connecting' : 'off', error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<FeedbackData>) => { data = { ...data, ...patch }; listeners.forEach((l) => l()); };
const put = (e: FeedbackEntry) => set({ rows: [e, ...data.rows.filter((x) => x.id !== e.id)].sort((a, b) => b.createdAt - a.createdAt) });

async function load() {
  const from = new Date(Date.now() - DAYS * 86400000).toISOString();
  const all: Row[] = [];
  while (all.length < KEEP) {
    const { data: rows, error } = await supabase().from(TABLE).select('*').eq('site', currentSiteId()).gte('created_at', from)
      .order('created_at', { ascending: false }).range(all.length, all.length + PAGE - 1);
    if (error) return set({ status: 'error', error: /patient_feedback/.test(error.message) ? 'The feedback table is not set up on the server yet.' : error.message });
    all.push(...(rows as Row[]));
    if (rows.length < PAGE) break;
  }
  set({ rows: all.map(fromRow), status: 'live', error: null });
}

let started = false;
function start() {
  if (started || !backendOn || !getAccess()) return;
  started = true;
  void load();
  supabase().channel(`patient-feedback-${currentSiteId()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `site=eq.${currentSiteId()}` }, (p: { new?: Record<string, unknown> }) => { const r = p.new as unknown as Row | undefined; if (r?.id) put(fromRow(r)); })
    // Every (re)connection reads the list again, so nothing sent while offline is missed.
    .subscribe((s: string) => { if (s === 'SUBSCRIBED') void load(); else if (s !== 'CLOSED') set({ status: 'error', error: 'The live connection was lost. Trying again.' }); });
}

/** Everything of the last 180 days, newest first, and whether it is up to date. */
export function useFeedback(): FeedbackData {
  useEffect(start, []);
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => data);
}

/** A card was picked up or closed. Shown at once; a change the server refuses is taken back. */
export async function setFeedbackStatus(ids: string[], status: FeedbackStatus) {
  const before = data.rows;
  set({ rows: before.map((r) => (ids.includes(r.id) ? { ...r, status, statusAt: Date.now() } : r)) });
  const { data: saved, error } = await supabase().from(TABLE).update({ status }).in('id', ids).select();
  if (error || !saved?.length) { set({ rows: before }); toast.error(`Not saved: ${error?.message ?? 'the server did not accept it'}`); return; }
  (saved as Row[]).forEach((r) => put(fromRow(r)));
}

/** The surveys there are answers for, under their newest name. */
export const answeredSurveys = (rows: FeedbackEntry[]) => {
  const m = new Map<string, string>();
  rows.forEach((r) => { if (r.kind === 'survey' && !m.has(r.optionId)) m.set(r.optionId, r.nameEn); });
  return [...m].map(([id, name]) => ({ id, name }));
};
