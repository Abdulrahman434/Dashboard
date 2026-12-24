/**
 * Which TVs may show their patient (server side: supabase/sql/patients.sql). A TV whose bed has a patient asks with a
 * secret only it knows, and shows a 4-digit code; staff allow the TV that shows the same code, once. The server never
 * gives a name to a screen that was not allowed.
 */
import { useCallback, useEffect, useState } from 'react';
import { backendOn, supabase } from '../backend/sync';

interface ScreenKey { serial: string; code: string; asked_at: string; allowed_at: string | null; allowed_by: string | null }
export interface PatientAccess {
  /** The code of the screen asking now; it asks again every minute. */
  waiting: string | null;
  allowed: { at: string; by: string | null } | null;
}

const ASKING_MS = 10 * 60_000;
/** Hidden for now (2026-12-24): the TVs show no code (SHOW in their hospital/patient.js), so there is nothing to allow. */
const SHOW_PATIENTS = false;

/** Per TV (serial) of the site, asked again every 15 s while mounted. null: the server does not hand out patients. */
export function usePatientAccess(site: string) {
  const [access, setAccess] = useState<Record<string, PatientAccess> | null>(null);
  const refresh = useCallback(async () => {
    if (!backendOn || !SHOW_PATIENTS) return;
    const { data, error } = await supabase().from('screen_keys').select('serial,code,asked_at,allowed_at,allowed_by').eq('site', site).order('asked_at', { ascending: true });
    if (error) return; // no connection keeps what was read; a server without it never gives a first answer
    const out: Record<string, PatientAccess> = {};
    for (const k of data as ScreenKey[]) {
      const a = (out[k.serial] ??= { waiting: null, allowed: null });
      if (k.allowed_at) a.allowed = { at: k.allowed_at, by: k.allowed_by };
      else if (Date.now() - Date.parse(k.asked_at) < ASKING_MS) a.waiting = k.code;
    }
    setAccess(out);
  }, [site]);
  useEffect(() => {
    setAccess(null);
    if (!SHOW_PATIENTS) return;
    void refresh();
    const t = window.setInterval(() => void refresh(), 15_000);
    return () => clearInterval(t);
  }, [refresh]);

  const call = async (fn: string, args: Record<string, string>) => {
    const { error } = await supabase().rpc(fn, args);
    await refresh();
    if (error) throw new Error(error.message);
  };
  return {
    access,
    allow: (serial: string, code: string) => call('screen_allow', { p_serial: serial, p_code: code }),
    stop: (serial: string) => call('screen_stop', { p_serial: serial }),
  };
}
