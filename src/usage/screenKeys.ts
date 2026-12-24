/**
 * Which TVs show their patient (server side: supabase/sql/patients.sql). A TV proves itself with a secret it made on its
 * first start; the server takes the first one as the TV's own, so nothing has to be done here. Another one for the same
 * TV (it was reset or replaced, or somebody else is asking), or a TV staff stopped, gets no name until staff allow it.
 */
import { useCallback, useEffect, useState } from 'react';
import { backendOn, supabase } from '../backend/sync';

interface ScreenKey { serial: string; code: string; asked_at: string; allowed_at: string | null; allowed_by: string | null; stopped_at: string | null }
export interface PatientAccess {
  /** The request of the screen asking now (what screen_allow needs); it asks again every minute. */
  waiting: string | null;
  /** How many screens ask as this TV now: more than one is not right. */
  asking: number;
  /** by: the staff who allowed it, or null when it is the TV's first secret. */
  allowed: { at: string; by: string | null } | null;
  stopped: boolean;
}

const ASKING_MS = 10 * 60_000;

/** Per TV (serial) of the site, asked again every 15 s while mounted. null: the server does not hand out patients. */
export function usePatientAccess(site: string) {
  const [access, setAccess] = useState<Record<string, PatientAccess> | null>(null);
  const refresh = useCallback(async () => {
    if (!backendOn) return;
    const { data, error } = await supabase().from('screen_keys').select('serial,code,asked_at,allowed_at,allowed_by,stopped_at').eq('site', site).order('asked_at', { ascending: true });
    if (error) return; // no connection keeps what was read; a server without it never gives a first answer
    const out: Record<string, PatientAccess> = {};
    for (const k of data as ScreenKey[]) {
      const a = (out[k.serial] ??= { waiting: null, asking: 0, allowed: null, stopped: false });
      if (k.allowed_at) a.allowed = { at: k.allowed_at, by: k.allowed_by };
      else {
        if (k.stopped_at) a.stopped = true;
        if (Date.now() - Date.parse(k.asked_at) < ASKING_MS) { a.waiting = k.code; a.asking++; }
      }
    }
    setAccess(out);
  }, [site]);
  useEffect(() => {
    setAccess(null);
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
