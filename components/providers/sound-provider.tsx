"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  isSoundEnabled,
  playSound,
  setSoundEnabled as persistSoundEnabled,
  subscribeSoundEnabled,
  type SoundCue,
} from "@/lib/sfx";

interface SoundContextValue {
  enabled: boolean;
  toggle: () => void;
  setEnabled: (v: boolean) => void;
  play: (cue: SoundCue) => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

/**
 * Global sound controller backed by an external store (localStorage).
 * Sound is OFF by default; the user opts in. Never autoplays — `play` is a
 * no-op until enabled by the user.
 */
export function SoundProvider({ children }: { children: ReactNode }) {
  const enabled = useSyncExternalStore(
    subscribeSoundEnabled,
    () => isSoundEnabled(),
    () => false,
  );

  const setEnabled = useCallback((v: boolean) => {
    persistSoundEnabled(v);
  }, []);

  const toggle = useCallback(() => {
    persistSoundEnabled(!isSoundEnabled());
  }, []);

  const play = useCallback((cue: SoundCue) => {
    playSound(cue);
  }, []);

  const value = useMemo(
    () => ({ enabled, toggle, setEnabled, play }),
    [enabled, toggle, setEnabled, play],
  );

  return (
    <SoundContext.Provider value={value}>{children}</SoundContext.Provider>
  );
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (ctx) return ctx;
  // Safe fallback when provider is absent
  return {
    enabled: false,
    toggle: () => {},
    setEnabled: () => {},
    play: () => {},
  };
}
