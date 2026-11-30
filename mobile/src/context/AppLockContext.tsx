/**
 * AppLockContext — manages the locked/unlocked state of the app.
 *
 * • Checks lock on foreground resume (AppState change).
 * • Records last-active time when the app backgrounds.
 * • Exposes `isLocked` and `unlock()` for consumers.
 * • The LockScreen is rendered by AppLockProvider itself so it overlays everything.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { LockScreen } from '../components/ui/LockScreen';
import { isLockEnabled, recordLastActive, shouldLockNow } from '../utils/appLock';

interface AppLockContextValue {
  isLocked: boolean;
  unlock: () => void;
  recheckLock: () => Promise<void>;
}

const AppLockContext = createContext<AppLockContextValue>({
  isLocked: false,
  unlock: () => {},
  recheckLock: async () => {},
});

export function AppLockProvider({ children }: { children: ReactNode }) {
  const [isLocked, setIsLocked] = useState(false);
  const appStateRef = useRef<AppStateStatus>(
    (AppState.currentState as AppStateStatus | null | undefined) ?? 'active',
  );

  const recheckLock = useCallback(async () => {
    try {
      const should = await shouldLockNow();
      if (should) setIsLocked(true);
    } catch {
      // best-effort
    }
  }, []);

  // Initial check on mount
  useEffect(() => {
    recheckLock();
  }, [recheckLock]);

  // AppState listener: background → record time; foreground → recheck lock
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (nextState: AppStateStatus) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === 'background' || nextState === 'inactive') {
        // Record when we went to background so we can compute elapsed time later
        try {
          const enabled = await isLockEnabled();
          if (enabled) await recordLastActive();
        } catch {}
      } else if (nextState === 'active' && (prev === 'background' || prev === 'inactive')) {
        // Came back to foreground — check if we should lock
        await recheckLock();
      }
    });

    return () => sub.remove();
  }, [recheckLock]);

  const unlock = useCallback(() => {
    setIsLocked(false);
    recordLastActive().catch(() => {});
  }, []);

  return (
    <AppLockContext.Provider value={{ isLocked, unlock, recheckLock }}>
      {children}
      <LockScreen visible={isLocked} onUnlocked={unlock} />
    </AppLockContext.Provider>
  );
}

export function useAppLock() {
  return useContext(AppLockContext);
}

