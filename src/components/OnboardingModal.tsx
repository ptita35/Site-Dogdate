import React, { useState } from 'react';
import {
  Check,
  Sparkles,
  HeartHandshake,
  Compass,
  SlidersHorizontal,
  ArrowRight,
  Upload,
} from 'lucide-react';
import { LOGO_PRESETS, useBrandLogo } from '../contexts/LogoContext';
import { useUiMode, UiMode } from '../contexts/UiModeContext';
import { BrandMark, PresetLogoSvg } from './BrandLogo';

interface OnboardingModalProps {
  open: boolean;
  userName?: string;
  onComplete: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  userName,
  onComplete,
}) => {
  const { config, selectPreset, setCustomLogo } = useBrandLogo();
  const { uiMode, setUiMode } = useUiMode();
  const [step, setStep] = useState<1 | 2>(1);
  const [uploadError, setUploadError] = useState<string | null>(null);

  if (!open) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Veuillez choisir une image (PNG, JPG ou SVG).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      if (file.type === 'image/svg+xml' || result.length < 250_000) {
        setCustomLogo(result);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setCustomLogo(result);
          return;
        }
        const minDim = Math.min(img.width, img.height);
        ctx.drawImage(
          img,
          (img.width - minDim) / 2,
          (img.height - minDim) / 2,
          minDim,
          minDim,
          0,
          0,
          256,
          256
        );
        setCustomLogo(canvas.toDataURL('image/png'));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const modeChoices: {
    id: UiMode;
    title: string;
    badge: string;
    description: string;
  }[] = [
    {
      id: 'basic',
      title: 'Mode Basique (Complet)',
      badge: 'Toutes les fonctions',
      description:
        'Cartes & grille, filtres détaillés, parcs en direct, balades collectives, garde de chien et certification.',
    },
    {
      id: 'simplified',
      title: 'Mode Simplifié (Essentiel)',
      badge: 'Idéal pour aller à l’essentiel',
      description:
        'Interface très lisible avec grands boutons et 3 onglets clairs : Rencontres, Messages et Paramètres / Profil.',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 bg-zinc-900/60 dark:bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-6 shadow-xl border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <BrandMark size="lg" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                Étape {step} sur 2 · Bienvenue{userName ? `, ${userName}` : ''}
              </p>
              <h2
                id="onboarding-title"
                className="font-display text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100"
              >
                {step === 1
                  ? 'Votre compte est prêt ! Comment souhaitez-vous utiliser DogDate ?'
                  : 'Choisissez maintenant le logo de votre application'}
              </h2>
            </div>
          </div>
        </div>

        {step === 1 ? (
          <div className="space-y-6">
            {/* Récapitulatif clair de l'utilité de l'app */}
            <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF9F7] dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700 space-y-3">
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-[#FF5A5F] shrink-0" />
                En résumé : une appli de rencontres entre personnes, avec les animaux comme point commun
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-zinc-600 dark:text-zinc-300">
                <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-700/70">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                    1. Rencontrez des personnes
                  </p>
                  <p>
                    Découvrez les membres autour de vous selon votre feeling et vos valeurs, avec ou sans chien.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-700/70">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                    2. Discutez simplement
                  </p>
                  <p>
                    Si vous vous plaisez mutuellement (ou par message direct), lancez la conversation facilement.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-700/70">
                  <p className="font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                    3. Partagez & entraidez
                  </p>
                  <p>
                    Balades à Rennes, sorties dans les parcs ou garde de chien de confiance lors de vos soirées.
                  </p>
                </div>
              </div>
            </div>

            {/* Choix du mode Basique vs Simplifié */}
            <div className="space-y-3">
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#00897B] shrink-0" />
                Choisissez votre mode d’affichage (modifiable à tout moment dans Paramètres / Profil)
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {modeChoices.map((choice) => {
                  const active = uiMode === choice.id;
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      onClick={() => setUiMode(choice.id)}
                      className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-2 ${
                        active
                          ? 'border-[#FF5A5F] bg-[#FF5A5F]/5 ring-2 ring-[#FF5A5F]/20'
                          : 'border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-base font-bold text-zinc-900 dark:text-zinc-100">
                          {choice.title}
                        </span>
                        {active && <Check className="w-4 h-4 text-[#FF5A5F] shrink-0" />}
                      </div>
                      <p className="text-[11px] font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                        {choice.badge}
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                        {choice.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={onComplete}
                className="text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                Passer cette étape
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Suivant : choisir le logo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Votre compte vient d’être créé ! Choisissez l’icône DogDate que vous préférez afficher dans l’application et sur l’écran d’accueil de votre appareil.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {LOGO_PRESETS.map((preset) => {
                const isSelected = !config.customUrl && config.presetId === preset.id;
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
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#FF5A5F] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {preset.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <label className="min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-2 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#FF5A5F]" />
                <span>Importer une image</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer"
                >
                  Retour
                </button>
                <button
                  type="button"
                  onClick={onComplete}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                  <span>Découvrir les profils</span>
                </button>
              </div>
            </div>

            {uploadError && (
              <p className="text-xs text-[#C9383D] dark:text-[#FF7A7E]">{uploadError}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
