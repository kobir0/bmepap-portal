import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import type { PresenceEntry } from '../types';
import { useAppStore } from '../store/useAppStore';
import { haptics } from '../services/haptics';

const CHANNEL_NAME = 'bmepap_react_presence_v1';
const TTL_MS = 25000;

interface TabMsg {
  type: 'ping' | 'leave';
  tabId: string;
  user: string;
  role: string;
  state: 'active' | 'idle';
  at: number;
}

export function usePresence() {
  const session = useAppStore((s) => s.session);
  const setPresence = useAppStore((s) => s.setPresence);
  const pushPresenceActivity = useAppStore((s) => s.pushPresenceActivity);
  const tabIdRef = useRef<string>('');
  const tabsRef = useRef<Map<string, TabMsg>>(new Map());
  const lastInputRef = useRef<number>(0);
  const knownUsersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!session) return;
    if (!tabIdRef.current) tabIdRef.current = `tab_${Math.random().toString(36).slice(2, 9)}`;
    lastInputRef.current = Date.now();
    const me = session.operatorKey || session.name;
    const myRole = session.role;
    const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

    const rebuild = (emitToast = true) => {
      const now = Date.now();
      const map = new Map<string, { tabs: number; activeTabs: number; role: string; lastSeen: number }>();

      const ownState: 'active' | 'idle' = now - lastInputRef.current > 120000 ? 'idle' : 'active';
      map.set(me, { tabs: 1, activeTabs: ownState === 'active' ? 1 : 0, role: myRole, lastSeen: now });

      for (const [id, msg] of tabsRef.current.entries()) {
        if (now - msg.at > TTL_MS) {
          tabsRef.current.delete(id);
          continue;
        }
        const cur = map.get(msg.user) || { tabs: 0, activeTabs: 0, role: msg.role, lastSeen: 0 };
        cur.tabs += 1;
        if (msg.state === 'active') cur.activeTabs += 1;
        if (msg.at > cur.lastSeen) cur.lastSeen = msg.at;
        map.set(msg.user, cur);
      }

      const list: PresenceEntry[] = [...map.entries()].map(([user, info]) => ({
        user,
        role: info.role,
        tabs: info.tabs,
        deviceCount: 1,
        state: info.activeTabs > 0 ? 'active' : 'idle',
        lastSeen: info.lastSeen,
      }));

      const nextSet = new Set(list.map((x) => x.user));
      if (emitToast && knownUsersRef.current.size > 0) {
        for (const u of nextSet) {
          if (u !== me && !knownUsersRef.current.has(u)) {
            toast.success(`${u} is Online...`, { duration: 3000 });
            pushPresenceActivity({ type: 'join', user: u, at: now });
            haptics.notify();
          }
        }
        for (const u of knownUsersRef.current) {
          if (u !== me && !nextSet.has(u)) {
            toast.info(`${u} Left...`, { duration: 3000 });
            pushPresenceActivity({ type: 'leave', user: u, at: now });
            haptics.notify();
          }
        }
      }
      knownUsersRef.current = nextSet;
      setPresence(list);
    };

    const ping = () => {
      const msg: TabMsg = {
        type: 'ping',
        tabId: tabIdRef.current,
        user: me,
        role: myRole,
        state: Date.now() - lastInputRef.current > 120000 ? 'idle' : 'active',
        at: Date.now(),
      };
      bc?.postMessage(msg);
      rebuild(true);
    };

    if (bc) {
      bc.onmessage = (ev) => {
        const d = ev.data as TabMsg;
        if (!d || d.tabId === tabIdRef.current) return;
        if (d.type === 'leave') tabsRef.current.delete(d.tabId);
        else tabsRef.current.set(d.tabId, d);
        rebuild(true);
      };
    }

    const markActive = () => { lastInputRef.current = Date.now(); };
    ['pointerdown', 'keydown', 'scroll'].forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    const onUnload = () => bc?.postMessage({ type: 'leave', tabId: tabIdRef.current, user: me, role: myRole, state: 'idle', at: Date.now() });
    window.addEventListener('pagehide', onUnload);

    pushPresenceActivity({ type: 'join', user: me, at: Date.now() });
    ping();
    const timer = setInterval(ping, 6000);
    return () => {
      clearInterval(timer);
      onUnload();
      window.removeEventListener('pagehide', onUnload);
      ['pointerdown', 'keydown', 'scroll'].forEach((ev) => window.removeEventListener(ev, markActive));
      bc?.close();
    };
  }, [session, setPresence, pushPresenceActivity]);
}
