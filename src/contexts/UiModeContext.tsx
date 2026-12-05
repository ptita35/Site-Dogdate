import React, { createContext, useCallback, useContext, useState } from 'react';

export type UiMode = 'basic' | 'simplified';

const STORAGE_KEY = 'dogdate_ui_mode_v1';

function readStoredUiMode(): UiMode {
  if (typeof window === 'undefined') return 'basic';
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    return val === 'simplified' ? 'simplified' : 'basic';
  } catch {
    return 'basic';
  }
}

interface UiModeContextValue {
  uiMode: UiMode;
  isSimplified: boolean;
  setUiMode: (mode: UiMode) => void;
  toggleUiMode: () => void;
}

const UiModeContext = createContext<UiModeContextValue | null>(null);

export const UiModeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [uiMode, setUiModeState] = useState<UiMode>(() => readStoredUiMode());

  const setUiMode = useCallback((mode: UiMode) => {
    setUiModeState(mode);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, mode);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const toggleUiMode = useCallback(() => {
    setUiMode(uiMode === 'basic' ? 'simplified' : 'basic');
  }, [uiMode, setUiMode]);

  return (
    <UiModeContext.Provider
      value={{
        uiMode,
        isSimplified: uiMode === 'simplified',
        setUiMode,
        toggleUiMode,
      }}
    >
      {children}
    </UiModeContext.Provider>
  );
};

export function useUiMode(): UiModeContextValue {
  const ctx = useContext(UiModeContext);
  if (!ctx) {
    return {
      uiMode: 'basic',
      isSimplified: false,
      setUiMode: () => undefined,
      toggleUiMode: () => undefined,
    };
  }
  return ctx;
}
