"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  hydrateSoundPreference,
  isSoundEnabled,
  playSound,
  setSoundEnabled as persistSoundEnabled,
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
 * Global sound controller. Sound is OFF by default; the user opts in.
 * Never autoplays — `play` is a no-op until enabled by the user.
 */
export function SoundProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState(false);

  useEffect(() => {
    setEnabledState(hydrateSoundPreference());
  }, []);

  const setEnabled = useCallback((v: boolean) => {
    persistSoundEnabled(v);
    setEnabledState(v);
  }, []);

  const toggle = useCallback(() => {
    const next = !isSoundEnabled();
    persistSoundEnabled(next);
    setEnabledState(next);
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
  if (!ctx) {
    // Safe fallback when provider is absent (e.g. isolated storybook-like usage)
    return {
      enabled: false,
      toggle: () => {},
      setEnabled: () => {},
      play: () => {},
    };
  }
  return ctx;
}
