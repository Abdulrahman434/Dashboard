import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  careSuiteService,
  CARESUITE_EVENT,
  placeLabel,
  roomIdOf,
  servicePlace,
  type Team,
  type TeamCategory,
  type LibraryItem,
  type WorkflowStep,
  type CSRequest,
  type DeviceRow,
} from '../services/careSuiteService';
import { liveStatus, startServiceRequests } from '../services/serviceRequests';
import { sampleOn, sampleRequests } from '../services/sampleRequests';
import { isTvType, useSiteDevices } from '../usage/siteDevices';
import { useTabletFields } from '../usage/overrides';
import { patientAt, useCurrentPatients } from '../osense/feed';
import { backendOn, currentSiteId } from '../backend/sync';
import { getDb } from '../admin/store/adminStore';
import { groupNameOf } from '../services/deviceGroups';

/**
 * Subscribe to the CareSuite store so any consumer (sidebar, User Roles,
 * Library/Workflow/Teams pages, dashboards) stays in sync after a
 * create/update/delete — including across browser tabs (native `storage`
 * event), same pattern as useNurseStations. `requests` are the real ones, live;
 * while `sample` is on they are the sample ones, only to look at.
 */
export function useCareSuite() {
  const [categories, setCategories] = useState<TeamCategory[]>(() => careSuiteService.listCategories());
  const [library, setLibrary] = useState<LibraryItem[]>(() => careSuiteService.listLibrary());
  const [workflow, setWorkflow] = useState<WorkflowStep[]>(() => careSuiteService.listWorkflow());
  const [teams, setTeams] = useState<Team[]>(() => careSuiteService.listTeams());
  const [requests, setRequests] = useState<CSRequest[]>(readRequests);
  const [sample, setSample] = useState(sampleOn);
  const [live, setLive] = useState(liveStatus);

  const refresh = useCallback(() => {
    setCategories(careSuiteService.listCategories());
    setLibrary(careSuiteService.listLibrary());
    setWorkflow(careSuiteService.listWorkflow());
    setTeams(careSuiteService.listTeams());
    setRequests(readRequests());
    setSample(sampleOn());
    setLive(liveStatus());
  }, []);

  useEffect(() => {
    startServiceRequests();
    refresh();
    window.addEventListener(CARESUITE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(CARESUITE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [refresh]);

  return { categories, library, workflow, teams, requests, sample, live, refresh };
}

const readRequests = (): CSRequest[] =>
  sampleOn() ? sampleRequests(careSuiteService.listWorkflow(), careSuiteService.listTeams()) : careSuiteService.listRequests();

/**
 * The site's rooms and beds, from its registered tablets and TVs (Device Manager): one row per room and bed, whatever
 * is in it. A device with no room yet is a row of its own. The sample terminals when `sample` is on, or with no server.
 */
export function useServiceRooms(sample = false): DeviceRow[] {
  const site = currentSiteId();
  const siteDevices = useSiteDevices(site);
  const fields = useTabletFields();
  const patients = useCurrentPatients();
  return useMemo(() => {
    if (sample || !backendOn) return careSuiteService.listSampleDevices();
    const rooms = new Map<string, DeviceRow>();
    siteDevices.filter((d) => d.registered).forEach((d) => {
      const f = fields[d.serial] ?? {}, inv = d.inventory;
      const roomNo = f.roomNo || inv?.room || '', bedNo = f.bedNo || inv?.bed || '';
      const place = roomNo || bedNo ? servicePlace(roomNo, bedNo) : `serial:${d.serial}`;
      const had = rooms.get(place);
      if (had) { had.isConnected ||= d.online; had.tag = 'CareInn15 + CareTV'; return; }
      rooms.set(place, {
        id: roomIdOf(place), deviceId: roomIdOf(place), place, roomNo, bedNo, label: placeLabel(roomNo, bedNo), mrn: patientAt(patients, roomNo, bedNo)?.mrn ?? '',
        building: f.building || inv?.building || '', floor: f.floor || inv?.floor || '', poc: f.poc ?? '', group: groupNameOf(getDb(), site, f.group), server: '',
        isConnected: d.online, isActive: true, tag: isTvType(d.type) ? 'CareTV' : 'CareInn15',
      });
    });
    return [...rooms.values()].sort((a, b) => Number(!a.roomNo) - Number(!b.roomNo) || a.label!.localeCompare(b.label!, undefined, { numeric: true }));
  }, [sample, siteDevices, fields, patients]);
}

/** Lightweight variant for consumers that only need the Teams list (sidebar, User Roles). */
export function useCareSuiteTeams() {
  const [teams, setTeams] = useState<Team[]>(() => careSuiteService.listTeams());

  const refresh = useCallback(() => {
    setTeams(careSuiteService.listTeams());
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener(CARESUITE_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(CARESUITE_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [refresh]);

  return { teams, refresh };
}

/** Ticks every `intervalMs` — drives live "time in status" counters. */
export function useTick(intervalMs = 30000) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
}
