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
      inner = `<rect width="64" height="64" fill="#FF5A5F"/><path d="M32 54.5S13 42.5 13 27.8C13 19.8 19.3 13.8 26.3 13.8c3.8 0 5.7 2.1 5.7 4.4 0-2.3 1.9-4.4 5.7-4.4 7 0 13.3 6 13.3 14 0 14.7-19 26.7-19 26.7z" fill="#FFFFFF"/><circle cx="25.5" cy="26.5" r="2.6" fill="#FF5A5F"/><circle cx="32" cy="23" r="2.6" fill="#FF5A5F"/><circle cx="38.5" cy="26.5" r="2.6" fill="#FF5A5F"/><ellipse cx="32" cy="35" rx="5.5" ry="4.4" fill="#FF5A5F"/>`;
      break;
    case 'dog-badge':
      inner = `<rect width="64" height="64" fill="#FF5A5F"/><path d="M17 15l7.5 8.5h15L47 15l3.5 16c0 10-7.8 17.5-18.5 17.5S13.5 41 13.5 31L17 15z" fill="#FFFFFF"/><circle cx="25.5" cy="32.5" r="2.7" fill="#18181B"/><circle cx="38.5" cy="32.5" r="2.7" fill="#18181B"/><path d="M28.5 38.5h7L32 42.5z" fill="#FF5A5F"/><circle cx="32" cy="51.5" r="4.5" fill="#00897B"/>`;
      break;
    case 'rennes-duo':
      inner = `<rect width="64" height="64" fill="#00897B"/><circle cx="23.5" cy="32" r="15" fill="#FF5A5F"/><circle cx="40.5" cy="32" r="15" fill="#FFFFFF" fill-opacity="0.95"/>`;
      break;
    case 'bicolor-shield':
      inner = `<rect width="64" height="64" fill="#FF5A5F"/><rect x="32" y="0" width="32" height="64" fill="#00897B"/><circle cx="21" cy="22.5" r="4.3" fill="#FFFFFF"/><circle cx="32" cy="16.5" r="4.3" fill="#FFFFFF"/><circle cx="43" cy="22.5" r="4.3" fill="#FFFFFF"/><path d="M32 48c-6.8 0-11.8-4.7-11.8-10.2 0-3.8 2.8-7.5 7.3-9.2 2.8-1 6.2-1 9 0 4.5 1.7 7.3 5.4 7.3 9.2C43.8 43.3 38.8 48 32 48z" fill="#FFFFFF"/>`;
      break;
    case 'minimal-ink':
      inner = `<rect width="64" height="64" fill="#18181B"/><circle cx="18.5" cy="23.5" r="4.4" fill="#FF5A5F"/><circle cx="27" cy="15.5" r="4.4" fill="#FF5A5F"/><circle cx="37" cy="15.5" r="4.4" fill="#FF5A5F"/><circle cx="45.5" cy="23.5" r="4.4" fill="#FF5A5F"/><path d="M32 50s-12.5-7.4-12.5-15.2c0-4.2 3.2-7.4 7.1-7.4 2.4 0 4.4 1.2 5.4 3 1-1.8 3-3 5.4-3 3.9 0 7.1 3.2 7.1 7.4C44.5 42.6 32 50 32 50z" fill="#FF5A5F"/>`;
      break;
    case 'paw-heart':
    default:
      inner = `<rect width="64" height="64" fill="#FF5A5F"/><circle cx="17.5" cy="22.5" r="4.8" fill="#FFFFFF"/><circle cx="26.5" cy="14.5" r="4.8" fill="#FFFFFF"/><circle cx="37.5" cy="14.5" r="4.8" fill="#FFFFFF"/><circle cx="46.5" cy="22.5" r="4.8" fill="#FFFFFF"/><path d="M32 52.5S18 44 18 35c0-4.6 3.5-8.2 7.9-8.2 2.7 0 4.9 1.4 6.1 3.4 1.2-2 3.4-3.4 6.1-3.4 4.4 0 7.9 3.6 7.9 8.2C46 44 32 52.5 32 52.5z" fill="#FFFFFF"/>`;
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
    const iconHref = config.customUrl
      ? config.customUrl
      : buildFaviconSvgDataUrl(config.presetId);

    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = iconHref;

    let touchLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (!touchLink) {
      touchLink = document.createElement('link');
      touchLink.rel = 'apple-touch-icon';
      document.head.appendChild(touchLink);
    }
    touchLink.href = iconHref;

    // Génère aussi une icône PNG 180x180 plein cadre pour l'écran d'accueil iOS/Android
    if (!config.customUrl) {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = 180;
          canvas.height = 180;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, 180, 180);
            touchLink!.href = canvas.toDataURL('image/png');
          }
        } catch {
          // Conserve le SVG data URL en fallback
        }
      };
      img.src = iconHref;
    }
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
