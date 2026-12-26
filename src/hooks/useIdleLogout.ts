import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAppStore } from '../store/useAppStore';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes inactivity
const WARN_BEFORE_MS = 2 * 60 * 1000;   // warn 2 minutes prior

/**
 * Automatically signs out inactive users after 30 minutes to protect shared devices.
 */
export function useIdleLogout() {
  const session = useAppStore((s) => s.session);
  const signOut = useAppStore((s) => s.signOut);
  const navigate = useNavigate();

  const lastActiveRef = useRef<number>(0);
  const warnedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!session) return;

    lastActiveRef.current = Date.now();
    warnedRef.current = false;

    const markActive = () => {
      lastActiveRef.current = Date.now();
      warnedRef.current = false;
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const timer = window.setInterval(async () => {
      const idle = Date.now() - lastActiveRef.current;
      if (idle >= IDLE_TIMEOUT_MS) {
        window.clearInterval(timer);
        await signOut();
        toast.info('নিরাপত্তার জন্য ৩০ মিনিট নিষ্ক্রিয় থাকায় অটো সাইন-আউট করা হয়েছে।');
        navigate('/auth/signin', { replace: true });
      } else if (!warnedRef.current && idle >= IDLE_TIMEOUT_MS - WARN_BEFORE_MS) {
        warnedRef.current = true;
        toast.warning('২ মিনিট পর অটো সাইন-আউট হবে — কাজ চালিয়ে যেতে স্ক্রিনে ক্লিক করুন।');
      }
    }, 15000);

    return () => {
      window.clearInterval(timer);
      events.forEach((ev) => window.removeEventListener(ev, markActive));
    };
  }, [session, signOut, navigate]);
}
