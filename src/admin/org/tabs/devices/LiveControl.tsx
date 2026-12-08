import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Circle, Square, PhoneOff } from 'lucide-react';
import { Btn, Modal } from '../../../ui';
import { onSignal, sendCommand, sendSignal, type Signal } from '../../../lib/deviceLink';

/**
 * Live control of a terminal (POC), like AnyDesk: the device streams its
 * screen over WebRTC; clicks / drags / keys here go back on a data channel and
 * the device's accessibility service performs them. The person at the bed
 * accepts Android's screen-share prompt once per session.
 */
export default function LiveControl({ orgId, serial, onClose }: { orgId: string; serial: string; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const dc = useRef<RTCDataChannel | null>(null);
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const [status, setStatus] = useState('Starting…');
  const [live, setLive] = useState(false);

  useEffect(() => {
    const session = crypto.randomUUID();
    let pc: RTCPeerConnection | null = null;
    const signal = (kind: string, body: Record<string, unknown> = {}) => sendSignal(orgId, { serial, session, kind, ...body });

    const off = onSignal(orgId, async (m: Signal) => {
      if (m.serial !== serial || m.session !== session || m.from !== 'device') return;
      if (m.kind === 'status') {
        const st = String(m.status);
        setStatus(st === 'waiting' ? 'Waiting for someone to tap "Start now" on the device…'
          : st === 'denied' ? 'Screen sharing was declined on the device.'
          : st === 'live' ? 'Live' : st.startsWith('ended') ? `Session ${st}` : st);
        if (st === 'live') setLive(true);
        if (st.startsWith('ended') || st === 'denied') setLive(false);
        return;
      }
      if (m.kind === 'offer') {
        setStatus('Connecting…');
        pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        pc.ontrack = e => { if (video.current) { video.current.srcObject = e.streams[0] ?? new MediaStream([e.track]); video.current.play().catch(() => {}); } };
        pc.ondatachannel = e => { dc.current = e.channel; };
        pc.onicecandidate = e => { if (e.candidate) signal('ice', { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex }); };
        pc.onconnectionstatechange = () => {
          if (pc?.connectionState === 'connected') { setLive(true); setStatus('Live'); }
          if (pc?.connectionState === 'failed') { setLive(false); setStatus('Connection failed — the device and this browser could not reach each other.'); }
        };
        await pc.setRemoteDescription({ type: 'offer', sdp: String(m.sdp) });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        signal('answer', { sdp: answer.sdp });
        return;
      }
      if (m.kind === 'ice' && pc) {
        pc.addIceCandidate({ candidate: String(m.candidate), sdpMid: m.sdpMid as string, sdpMLineIndex: Number(m.sdpMLineIndex) }).catch(() => {});
      }
    });

    sendCommand(orgId, serial, 'live-start', { session }).then(r => { if (!r.ok) setStatus(`Could not start: ${r.error}`); });

    return () => {
      off();
      signal('stop');
      sendCommand(orgId, serial, 'live-stop', {}, 5000);
      pc?.close();
    };
  }, [orgId, serial]);

  const send = (e: Record<string, unknown>) => { if (dc.current?.readyState === 'open') dc.current.send(JSON.stringify(e)); };

  const point = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!live) return;
    if (e.key === 'Backspace') { send({ t: 'key', k: 'backspace' }); e.preventDefault(); }
    else if (e.key === 'Enter') { send({ t: 'key', k: 'enter' }); e.preventDefault(); }
    else if (e.key === 'Escape') { send({ t: 'key', k: 'back' }); e.preventDefault(); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { send({ t: 'text', v: e.key }); e.preventDefault(); }
  };

  const onPaste = (e: React.ClipboardEvent) => { const v = e.clipboardData.getData('text'); if (v && live) send({ t: 'text', v }); };

  return (
    <Modal title={`Live control — ${serial}`} subtitle={status} onClose={onClose} width="max-w-[1100px]"
      footer={<>
        <Btn variant="secondary" disabled={!live} onClick={() => send({ t: 'key', k: 'back' })}><ArrowLeft size={15} />Back</Btn>
        <Btn variant="secondary" disabled={!live} onClick={() => send({ t: 'key', k: 'home' })}><Circle size={15} />Home</Btn>
        <Btn variant="secondary" disabled={!live} onClick={() => send({ t: 'key', k: 'recents' })}><Square size={15} />Recents</Btn>
        <Btn variant="danger" onClick={onClose}><PhoneOff size={15} />End session</Btn>
      </>}>
      <div className="bg-[#0B1220] rounded-xl overflow-hidden flex items-center justify-center min-h-[300px]">
        <video ref={video} muted playsInline autoPlay tabIndex={0}
          className={`w-full h-auto outline-none select-none ${live ? 'cursor-pointer' : 'opacity-40'}`}
          onContextMenu={e => e.preventDefault()}
          onPointerDown={e => { if (!live) return; e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId); down.current = { ...point(e), t: performance.now() }; }}
          onPointerUp={e => {
            const d = down.current; down.current = null;
            if (!d || !live) return;
            const p = point(e);
            const ms = Math.round(Math.min(2000, Math.max(50, performance.now() - d.t)));
            send({ t: 'swipe', x1: d.x, y1: d.y, x2: p.x, y2: p.y, ms });
          }}
          onKeyDown={onKey} onPaste={onPaste} />
      </div>
      <p className="mt-2 text-[12px] text-[#6B7280]">Click to tap, hold to long-press, drag to swipe. Click the screen, then type to enter text; Esc is Back.</p>
    </Modal>
  );
}
