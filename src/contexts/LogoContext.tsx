import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

export type LogoPresetId =
  | 'paw-heart'
  | 'heart-paw'
  | 'dog-badge'
  | 'rennes-duo'
  | 'bicolor-shield'
  | 'minimal-ink';

export interface LogoPresetMeta {
  id: LogoPresetId;
  name: string;
  subtitle: string;
}

export const LOGO_PRESETS: LogoPresetMeta[] = [
  {
    id: 'paw-heart',
    name: 'Patte & Cœur',
    subtitle: 'Emblème corail officiel',
  },
  {
    id: 'heart-paw',
    name: 'Cœur Canin',
    subtitle: 'Cœur corail et empreinte',
  },
  {
    id: 'dog-badge',
    name: 'Compagnon Rennes',
    subtitle: 'Profil chien et médaille',
  },
  {
    id: 'rennes-duo',
    name: 'Duo Complices',
    subtitle: 'Corail & turquoise entrelacés',
  },
  {
    id: 'bicolor-shield',
    name: 'Blason Métropole',
    subtitle: 'Bicolore corail et turquoise',
  },
  {
    id: 'minimal-ink',
    name: 'Anthracite Épuré',
    subtitle: 'Contraste noir & corail',
  },
];

export interface BrandLogoConfig {
  presetId: LogoPresetId;
  customUrl?: string;
}

const STORAGE_KEY = 'dogdate_brand_logo_v1';

const DEFAULT_CONFIG: BrandLogoConfig = {
  presetId: 'paw-heart',
};

function isValidPresetId(value: unknown): value is LogoPresetId {
  return (
    typeof value === 'string' &&
    LOGO_PRESETS.some((preset) => preset.id === value)
  );
}

function readStoredLogoConfig(): BrandLogoConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<BrandLogoConfig>;
    return {
      presetId: isValidPresetId(parsed.presetId)
        ? parsed.presetId
        : DEFAULT_CONFIG.presetId,
      customUrl:
        typeof parsed.customUrl === 'string' && parsed.customUrl.trim()
          ? parsed.customUrl.trim()
          : undefined,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function buildFaviconSvgDataUrl(presetId: LogoPresetId): string {
  let inner = '';
  switch (presetId) {
    case 'heart-paw':
      inner = `<rect width="64" height="64" rx="16" fill="#FF5A5F"/><path d="M32 51s-16-10.4-16-22.2C16 22 21.3 17 27.2 17c3.3 0 4.8 1.9 4.8 3.6 0-1.7 1.5-3.6 4.8-3.6C42.7 17 48 22 48 28.8 48 40.6 32 51 32 51z" fill="#FFFFFF"/>`;
      break;
    case 'dog-badge':
      inner = `<rect width="64" height="64" rx="16" fill="#FF5A5F"/><path d="M21 20l5 7h12l5-7 3 13c0 8-6 14-14 14s-14-6-14-14l3-13z" fill="#FFFFFF"/><circle cx="27" cy="34" r="2.2" fill="#18181B"/><circle cx="37" cy="34" r="2.2" fill="#18181B"/><circle cx="32" cy="49" r="3.5" fill="#00897B"/>`;
      break;
    case 'rennes-duo':
      inner = `<rect width="64" height="64" rx="16" fill="#00897B"/><circle cx="25" cy="32" r="13" fill="#FF5A5F"/><circle cx="39" cy="32" r="13" fill="#FFFFFF" fill-opacity="0.92"/>`;
      break;
    case 'bicolor-shield':
      inner = `<rect width="64" height="64" rx="16" fill="#FF5A5F"/><path d="M32 0h16c8.8 0 16 7.2 16 16v32c0 8.8-7.2 16-16 16H32V0z" fill="#00897B"/><circle cx="32" cy="35" r="9" fill="#FFFFFF"/><circle cx="23" cy="23" r="3.5" fill="#FFFFFF"/><circle cx="32" cy="19" r="3.5" fill="#FFFFFF"/><circle cx="41" cy="23" r="3.5" fill="#FFFFFF"/>`;
      break;
    case 'minimal-ink':
      inner = `<rect width="64" height="64" rx="16" fill="#18181B"/><circle cx="32" cy="37" r="9" fill="#FF5A5F"/><circle cx="22" cy="24" r="3.6" fill="#FF5A5F"/><circle cx="32" cy="19" r="3.6" fill="#FF5A5F"/><circle cx="42" cy="24" r="3.6" fill="#FF5A5F"/>`;
      break;
    case 'paw-heart':
    default:
      inner = `<rect width="64" height="64" rx="16" fill="#FF5A5F"/><circle cx="20" cy="24" r="4" fill="#FFFFFF"/><circle cx="28" cy="17" r="4" fill="#FFFFFF"/><circle cx="36" cy="17" r="4" fill="#FFFFFF"/><circle cx="44" cy="24" r="4" fill="#FFFFFF"/><path d="M32 48s-11-6.5-11-13.5c0-3.6 2.8-6.5 6.2-6.5 2.1 0 3.9 1.1 4.8 2.6.9-1.5 2.7-2.6 4.8-2.6 3.4 0 6.2 2.9 6.2 6.5C43 41.5 32 48 32 48z" fill="#FFFFFF"/>`;
      break;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${inner}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

interface LogoContextValue {
  config: BrandLogoConfig;
  isPickerOpen: boolean;
  openPicker: () => void;
  closePicker: () => void;
  selectPreset: (presetId: LogoPresetId) => void;
  setCustomLogo: (url: string) => void;
  resetLogo: () => void;
}

const LogoContext = createContext<LogoContextValue | null>(null);

export const LogoProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [config, setConfig] = useState<BrandLogoConfig>(() =>
    readStoredLogoConfig()
  );
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const persistConfig = useCallback((next: BrandLogoConfig) => {
    setConfig(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setConfig(readStoredLogoConfig());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = config.customUrl
      ? config.customUrl
      : buildFaviconSvgDataUrl(config.presetId);
  }, [config]);

  const openPicker = useCallback(() => setIsPickerOpen(true), []);
  const closePicker = useCallback(() => setIsPickerOpen(false), []);

  const selectPreset = useCallback(
    (presetId: LogoPresetId) => {
      persistConfig({ presetId, customUrl: undefined });
    },
    [persistConfig]
  );

  const setCustomLogo = useCallback(
    (url: string) => {
      const cleaned = url.trim();
      if (!cleaned) return;
      persistConfig({
        presetId: config.presetId,
        customUrl: cleaned,
      });
    },
    [config.presetId, persistConfig]
  );

  const resetLogo = useCallback(() => {
    persistConfig(DEFAULT_CONFIG);
  }, [persistConfig]);

  return (
    <LogoContext.Provider
      value={{
        config,
        isPickerOpen,
        openPicker,
        closePicker,
        selectPreset,
        setCustomLogo,
        resetLogo,
      }}
    >
      {children}
    </LogoContext.Provider>
  );
};

export function useBrandLogo(): LogoContextValue {
  const ctx = useContext(LogoContext);
  if (!ctx) {
    return {
      config: DEFAULT_CONFIG,
      isPickerOpen: false,
      openPicker: () => undefined,
      closePicker: () => undefined,
      selectPreset: () => undefined,
      setCustomLogo: () => undefined,
      resetLogo: () => undefined,
    };
  }
  return ctx;
}
