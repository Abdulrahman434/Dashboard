/**
 * POC device simulator — open /device-sim?org=org-demo&serial=SN557P in another tab or on a phone.
 * Acts like a bedside terminal: shows Online in Live Assets and obeys remote commands.
 */
import { useEffect, useRef, useState } from 'react';
import { connectDevice, deviceLinkConfigured, type CommandType } from './lib/deviceLink';

export default function DeviceSimulator() {
  const q = new URLSearchParams(location.search);
  const org = q.get('org') || 'org-demo';
  const serial = q.get('serial') || 'SN557P';
  const [volume, setVolume] = useState(50);
  const [brightness, setBrightness] = useState(70);
  const [log, setLog] = useState<string[]>([]);
  const [booting, setBooting] = useState(false);
  const [reloads, setReloads] = useState(0);
  const st = useRef({ volume, brightness });
  st.current = { volume, brightness };

  useEffect(() => {
    if (!deviceLinkConfigured) return;
    const add = (s: string) => setLog(l => [`${new Date().toLocaleTimeString()}  ${s}`, ...l].slice(0, 12));
    return connectDevice(org, () => ({ serial, app: 'com.careinn.bedside', version: '1.6.3', ip: '192.168.1.50', mode: 'Cloud', ...st.current, at: '' }),
      async (type: CommandType, params) => {
        add(`Command: ${type}${params.value !== undefined ? ` ${params.value}%` : ''}`);
        switch (type) {
          case 'set-volume': setVolume(Number(params.value)); return;
          case 'set-brightness': setBrightness(Number(params.value)); return;
          case 'refresh': case 'restart-app': case 'clear-cache': setReloads(n => n + 1); return;
          case 'reboot': setBooting(true); setTimeout(() => setBooting(false), 5000); return;
          case 'screenshot': return snapshot(serial, st.current.volume, st.current.brightness);
        }
      });
  }, [org, serial]);

  if (!deviceLinkConfigured) return <div style={{ padding: 40, fontFamily: 'sans-serif' }}>Device link not configured — set VITE_POC_SUPABASE_URL and VITE_POC_SUPABASE_ANON_KEY in .env.local.</div>;

  return (
    <div style={{ minHeight: '100vh', background: '#0b1630', color: '#fff', fontFamily: 'sans-serif', padding: 24, filter: `brightness(${0.3 + brightness / 100 * 0.7})` }}>
      {booting ? <h1 style={{ textAlign: 'center', marginTop: '30vh' }}>Rebooting…</h1> : (
        <>
          <h1 style={{ margin: 0 }}>CareInn bedside — simulator</h1>
          <p style={{ opacity: .7 }}>Serial <b>{serial}</b> · site {org} · content reloaded {reloads}×</p>
          <p>Volume {volume}% · Brightness {brightness}%</p>
          <h3>Received commands</h3>
          <pre style={{ background: '#ffffff14', padding: 12, borderRadius: 8, minHeight: 120 }}>{log.join('\n') || 'Waiting…'}</pre>
        </>
      )}
    </div>
  );
}

/** Stand-in for a real screen capture: draws the simulated screen to a small JPEG. */
function snapshot(serial: string, volume: number, brightness: number) {
  const c = document.createElement('canvas'); c.width = 480; c.height = 270;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b1630'; g.fillRect(0, 0, 480, 270);
  g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.fillText('CareInn bedside', 20, 40);
  g.font = '16px sans-serif'; g.fillText(`Serial ${serial}`, 20, 80);
  g.fillText(`Volume ${volume}%  ·  Brightness ${brightness}%`, 20, 110);
  g.fillText(new Date().toLocaleString(), 20, 250);
  return c.toDataURL('image/jpeg', 0.7);
}
