import React, { useEffect, useState } from 'react';
import { Check, ImagePlus, RotateCcw, Upload, X } from 'lucide-react';
import {
  LOGO_PRESETS,
  LogoPresetId,
  useBrandLogo,
} from '../contexts/LogoContext';

export type BrandMarkSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<BrandMarkSize, string> = {
  xs: 'w-6 h-6 rounded-lg',
  sm: 'w-8 h-8 rounded-xl',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-2xl',
  xl: 'w-16 h-16 rounded-2xl',
};

export const PresetLogoSvg: React.FC<{
  presetId: LogoPresetId;
  className?: string;
}> = ({ presetId, className = 'w-full h-full' }) => {
  switch (presetId) {
    case 'heart-paw':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect width="64" height="64" fill="#FF5A5F" />
          <path
            d="M32 54.5S13 42.5 13 27.8C13 19.8 19.3 13.8 26.3 13.8c3.8 0 5.7 2.1 5.7 4.4 0-2.3 1.9-4.4 5.7-4.4 7 0 13.3 6 13.3 14 0 14.7-19 26.7-19 26.7z"
            fill="#FFFFFF"
          />
          <circle cx="25.5" cy="26.5" r="2.6" fill="#FF5A5F" />
          <circle cx="32" cy="23" r="2.6" fill="#FF5A5F" />
          <circle cx="38.5" cy="26.5" r="2.6" fill="#FF5A5F" />
          <ellipse cx="32" cy="35" rx="5.5" ry="4.4" fill="#FF5A5F" />
        </svg>
      );

    case 'dog-badge':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect width="64" height="64" fill="#FF5A5F" />
          <path
            d="M17 15l7.5 8.5h15L47 15l3.5 16c0 10-7.8 17.5-18.5 17.5S13.5 41 13.5 31L17 15z"
            fill="#FFFFFF"
          />
          <circle cx="25.5" cy="32.5" r="2.7" fill="#18181B" />
          <circle cx="38.5" cy="32.5" r="2.7" fill="#18181B" />
          <path d="M28.5 38.5h7L32 42.5z" fill="#FF5A5F" />
          <circle cx="32" cy="51.5" r="4.5" fill="#00897B" />
          <circle cx="32" cy="51.5" r="1.8" fill="#FFFFFF" />
        </svg>
      );

    case 'rennes-duo':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect width="64" height="64" fill="#00897B" />
          <circle cx="23.5" cy="32" r="15" fill="#FF5A5F" />
          <circle cx="40.5" cy="32" r="15" fill="#FFFFFF" fillOpacity="0.95" />
          <path
            d="M32 22.8c2.6 2.6 4.1 5.8 4.1 9.2s-1.5 6.6-4.1 9.2c-2.6-2.6-4.1-5.8-4.1-9.2s1.5-6.6 4.1-9.2z"
            fill="#FF9E9F"
          />
          <circle cx="23" cy="31.5" r="3" fill="#FFFFFF" />
          <circle cx="41" cy="31.5" r="3" fill="#00897B" />
        </svg>
      );

    case 'bicolor-shield':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect width="64" height="64" fill="#FF5A5F" />
          <rect x="32" y="0" width="32" height="64" fill="#00897B" />
          <circle cx="21" cy="22.5" r="4.3" fill="#FFFFFF" />
          <circle cx="32" cy="16.5" r="4.3" fill="#FFFFFF" />
          <circle cx="43" cy="22.5" r="4.3" fill="#FFFFFF" />
          <path
            d="M32 48c-6.8 0-11.8-4.7-11.8-10.2 0-3.8 2.8-7.5 7.3-9.2 2.8-1 6.2-1 9 0 4.5 1.7 7.3 5.4 7.3 9.2C43.8 43.3 38.8 48 32 48z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'minimal-ink':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect width="64" height="64" fill="#18181B" />
          <circle cx="18.5" cy="23.5" r="4.4" fill="#FF5A5F" />
          <circle cx="27" cy="15.5" r="4.4" fill="#FF5A5F" />
          <circle cx="37" cy="15.5" r="4.4" fill="#FF5A5F" />
          <circle cx="45.5" cy="23.5" r="4.4" fill="#FF5A5F" />
          <path
            d="M32 50s-12.5-7.4-12.5-15.2c0-4.2 3.2-7.4 7.1-7.4 2.4 0 4.4 1.2 5.4 3 1-1.8 3-3 5.4-3 3.9 0 7.1 3.2 7.1 7.4C44.5 42.6 32 50 32 50z"
            fill="#FF5A5F"
          />
        </svg>
      );

    case 'paw-heart':
    default:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <rect width="64" height="64" fill="#FF5A5F" />
          <circle cx="17.5" cy="22.5" r="4.8" fill="#FFFFFF" />
          <circle cx="26.5" cy="14.5" r="4.8" fill="#FFFFFF" />
          <circle cx="37.5" cy="14.5" r="4.8" fill="#FFFFFF" />
          <circle cx="46.5" cy="22.5" r="4.8" fill="#FFFFFF" />
          <path
            d="M32 52.5S18 44 18 35c0-4.6 3.5-8.2 7.9-8.2 2.7 0 4.9 1.4 6.1 3.4 1.2-2 3.4-3.4 6.1-3.4 4.4 0 7.9 3.6 7.9 8.2C46 44 32 52.5 32 52.5z"
            fill="#FFFFFF"
          />
        </svg>
      );
  }
};

export const BrandMark: React.FC<{
  size?: BrandMarkSize;
  className?: string;
}> = ({ size = 'sm', className = '' }) => {
  const { config } = useBrandLogo();
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [config.customUrl]);

  const boxClass = `${SIZE_CLASSES[size]} overflow-hidden inline-flex items-center justify-center shrink-0 ${className}`;

  if (config.customUrl && !imgError) {
    return (
      <span className={`${boxClass} bg-white border border-zinc-200`}>
        <img
          src={config.customUrl}
          alt="Logo DogDate"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </span>
    );
  }

  return (
    <span className={boxClass}>
      <PresetLogoSvg presetId={config.presetId} />
    </span>
  );
};

export const BrandLockup: React.FC<{
  size?: BrandMarkSize;
  label?: string;
  className?: string;
}> = ({ size = 'sm', label = 'DogDate', className = '' }) => {
  return (
    <span
      className={`font-display text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}
    >
      <BrandMark size={size} />
      <span>{label}</span>
    </span>
  );
};

export const LogoPickerModal: React.FC = () => {
  const {
    config,
    isPickerOpen,
    closePicker,
    selectPreset,
    setCustomLogo,
    resetLogo,
  } = useBrandLogo();

  const [urlInput, setUrlInput] = useState(config.customUrl || '');
  const [uploadError, setUploadError] = useState<string | null>(null);

  if (!isPickerOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Veuillez sélectionner un fichier image (PNG, JPG ou SVG).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setUploadError('Impossible de lire ce fichier.');
        return;
      }

      // Les SVG ou petites images (< 250 Ko) sont conservées telles quelles
      if (file.type === 'image/svg+xml' || result.length < 250_000) {
        setUrlInput(result);
        setCustomLogo(result);
        return;
      }

      // Sinon redimensionnement propre en 256x256 pour garantir rapidité et persistance
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setCustomLogo(result);
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        const compressed = canvas.toDataURL('image/png');
        setUrlInput(compressed);
        setCustomLogo(compressed);
      };
      img.onerror = () => {
        setUploadError('Format image non pris en charge.');
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleApplyUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setUploadError('Collez un lien d’image ou importez un fichier.');
      return;
    }
    setCustomLogo(trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logo-picker-title"
      className="fixed inset-0 z-50 bg-zinc-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-6 shadow-xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3.5">
            <BrandMark size="lg" />
            <div>
              <h2
                id="logo-picker-title"
                className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100"
              >
                Choisir le logo DogDate
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Ce logo s’affiche de façon identique partout : connexion,
                en-tête, profils, console superviseur et onglet du navigateur.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closePicker}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Galerie des logos vectoriels DogDate */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
            Logos DogDate proposés
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {LOGO_PRESETS.map((preset) => {
              const isSelected =
                !config.customUrl && config.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => selectPreset(preset.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-3 ${
                    isSelected
                      ? 'border-[#FF5A5F] bg-[#FF5A5F]/5 ring-2 ring-[#FF5A5F]/20'
                      : 'border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600 bg-white dark:bg-zinc-800/60'
                  }`}
                >
                  <span className="w-11 h-11 rounded-xl overflow-hidden shrink-0">
                    <PresetLogoSvg presetId={preset.id} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        {preset.name}
                      </p>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#FF5A5F] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {preset.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Importation d'un logo personnalisé */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
          <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5">
            <ImagePlus className="w-4 h-4 text-[#00897B]" />
            Ou utiliser votre propre logo (celui de l’application Android)
          </p>

          <div className="flex flex-col sm:flex-row gap-3">
            <label className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap">
              <Upload className="w-4 h-4 text-[#FF5A5F]" />
              <span>Importer un fichier (PNG, JPG, SVG)</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            <form
              onSubmit={handleApplyUrl}
              className="flex-1 flex items-center gap-2"
            >
              <input
                type="url"
                value={urlInput.startsWith('data:') ? '' : urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Ou coller l’URL d’un logo (https://…)"
                className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs focus:outline-none focus:border-[#FF5A5F]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Appliquer
              </button>
            </form>
          </div>

          {uploadError && (
            <p className="text-xs font-medium text-[#C9383D] dark:text-[#FF7A7E]">{uploadError}</p>
          )}
        </div>

        <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setUrlInput('');
              setUploadError(null);
              resetLogo();
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Logo par défaut
          </button>
          <button
            type="button"
            onClick={closePicker}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold cursor-pointer"
          >
            Terminer
          </button>
        </div>
      </div>
    </div>
  );
};
