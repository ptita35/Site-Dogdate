import React, { useEffect, useRef, useState } from 'react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  ShieldCheck,
  MapPin,
  HeartHandshake,
  ExternalLink,
  MessageSquarePlus,
  ChevronDown,
  ListOrdered,
  Moon,
  Sun,
} from 'lucide-react';
import { auth, db, googleProvider, githubProvider } from '../lib/firebase';
import { checkUserBanned } from '../lib/security';
import { useBrandLogo } from '../contexts/LogoContext';
import { useTheme } from '../contexts/ThemeContext';
import { BrandLockup } from './BrandLogo';

interface AuthGateProps {
  externalBanMessage?: string | null;
}

type AuthMode = 'login' | 'register' | 'reset';

function translateAuthError(codeOrMessage: string): string {
  if (codeOrMessage.includes('auth/invalid-credential') || codeOrMessage.includes('auth/wrong-password')) {
    return 'Adresse e-mail ou mot de passe incorrect. Vérifiez vos identifiants ou réinitialisez votre mot de passe.';
  }
  if (codeOrMessage.includes('auth/user-not-found')) {
    return 'Aucun compte n’est associé à cette adresse e-mail.';
  }
  if (codeOrMessage.includes('auth/email-already-in-use')) {
    return 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous ou réinitialisez votre mot de passe.';
  }
  if (codeOrMessage.includes('auth/weak-password')) {
    return 'Votre mot de passe doit contenir au moins 6 caractères.';
  }
  if (codeOrMessage.includes('auth/invalid-email')) {
    return 'L’adresse e-mail saisie ne semble pas valide.';
  }
  if (codeOrMessage.includes('auth/popup-closed-by-user')) {
    return 'La fenêtre de connexion a été fermée avant la fin de l’opération.';
  }
  if (codeOrMessage.includes('auth/account-exists-with-different-credential')) {
    return 'Un compte existe déjà avec cette adresse e-mail via un autre moyen de connexion (Google ou E-mail).';
  }
  if (codeOrMessage.includes('auth/operation-not-allowed')) {
    return 'Ce mode de connexion n’est pas encore activé. Utilisez Google, E-mail ou contactez dogdate@netc.fr.';
  }
  if (codeOrMessage.includes('auth/too-many-requests')) {
    return 'Trop de tentatives récentes. Patientez quelques minutes avant de réessayer.';
  }
  return 'La connexion n’a pas pu aboutir. Réessayez dans un instant ou écrivez à dogdate@netc.fr.';
}

export const AuthGate: React.FC<AuthGateProps> = ({ externalBanMessage }) => {
  const { openPicker } = useBrandLogo();
  const { isDark, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(externalBanMessage || null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const summaryRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!summaryOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (summaryRef.current && !summaryRef.current.contains(e.target as Node)) {
        setSummaryOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSummaryOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [summaryOpen]);

  useEffect(() => {
    if (externalBanMessage) {
      setErrorMsg(externalBanMessage);
    }
  }, [externalBanMessage]);

  const verifyPostAuthBan = async (uid: string, userEmail: string | null) => {
    const ban = await checkUserBanned({ uid, email: userEmail });
    if (ban.banned) {
      await signOut(auth);
      setErrorMsg(
        ban.reason ||
          'L’accès à DogDate est suspendu pour ce compte. Pour toute question, écrivez à dogdate@netc.fr.'
      );
      return true;
    }
    return false;
  };

  const handleOAuth = async (providerName: 'google' | 'github') => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const provider = providerName === 'google' ? googleProvider : githubProvider;
      const result = await signInWithPopup(auth, provider);
      await verifyPostAuthBan(result.user.uid, result.user.email);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(translateAuthError(msg));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Veuillez saisir votre adresse e-mail.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfoMsg(
          'Un lien de réinitialisation vient d’être envoyé à votre adresse e-mail. Pensez à vérifier vos courriers indésirables.'
        );
        setLoading(false);
        return;
      }

      // Vérification préalable par empreinte e-mail avant connexion/inscription
      const preBan = await checkUserBanned({ email: trimmedEmail });
      if (preBan.banned) {
        setErrorMsg(
          preBan.reason ||
            'Cette adresse e-mail ne peut pas accéder à DogDate. Contact : dogdate@netc.fr.'
        );
        setLoading(false);
        return;
      }

      if (mode === 'register') {
        if (!displayName.trim()) {
          setErrorMsg('Indiquez votre prénom ou pseudo pour créer votre espace.');
          setLoading(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        const cleanName = displayName.trim().slice(0, 80);
        await updateProfile(cred.user, { displayName: cleanName });
        try {
          await setDoc(
            doc(db, 'users', cred.user.uid),
            {
              uid: cred.user.uid,
              email: trimmedEmail.toLowerCase(),
              displayName: cleanName,
              firstName: cleanName.split(' ')[0] || cleanName,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch (profileErr) {
          console.error('Création initiale profil utilisateur:', profileErr);
        }
        await verifyPostAuthBan(cred.user.uid, cred.user.email);
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        await verifyPostAuthBan(cred.user.uid, cred.user.email);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(translateAuthError(msg));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] dark:bg-zinc-950 flex flex-col transition-colors">
      {/* Top Bar Contract (3 zones) */}
      <header id="top" className="w-full border-b border-zinc-200/80 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4 sm:gap-8">
          <BrandLockup size="sm" />
          <nav className="flex items-center gap-3 sm:gap-5 text-sm font-medium text-zinc-600 dark:text-zinc-300">
            <div className="relative" ref={summaryRef}>
              <button
                type="button"
                aria-expanded={summaryOpen}
                aria-haspopup="menu"
                onClick={() => setSummaryOpen((prev) => !prev)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  summaryOpen
                    ? 'border-[#FF5A5F] bg-[#FF5A5F]/5 text-zinc-900 dark:text-zinc-100'
                    : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5 text-[#FF5A5F]" />
                <span>Sommaire</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    summaryOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {summaryOpen && (
                <div
                  role="menu"
                  aria-label="Sommaire de la page"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-lg p-2 z-50 space-y-1"
                >
                  <p className="px-3 py-1.5 text-[11px] font-semibold text-zinc-400">
                    Sommaire de la page
                  </p>
                  {[
                    { href: '#top', label: '01. Présentation & Connexion' },
                    { href: '#rencontres', label: '02. Affinités canines' },
                    { href: '#parcs', label: '03. Parcs de Rennes' },
                    { href: '#petsitting', label: '04. Garde & Pet-Sitting' },
                    { href: '#animal-wellbeing-title', label: '05. Bien-être de l’animal' },
                    { href: '#assistance', label: '06. Données protégées & Aide' },
                  ].map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      onClick={() => setSummaryOpen(false)}
                      className="block px-3 py-2 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      {item.label}
                    </a>
                  ))}
                  <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      toggleTheme();
                      setSummaryOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                  >
                    {isDark ? (
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-zinc-500" />
                    )}
                    <span>{isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setSummaryOpen(false);
                      openPicker();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Choisir le logo DogDate
                  </button>
                  <a
                    href="https://forms.gle/mZujSYMF34VerkMz6"
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => setSummaryOpen(false)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC] hover:bg-[#00897B]/5 flex items-center justify-between"
                  >
                    <span>Retour de test</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? 'Activer le mode clair' : 'Activer le mode sombre'}
              aria-label={isDark ? 'Activer le mode clair' : 'Activer le mode sombre'}
              className="min-h-[38px] min-w-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <div className="hidden lg:flex items-center gap-6">
              <a href="#rencontres" className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0">
                Rencontres
              </a>
              <a href="#parcs" className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0">
                Parcs de Rennes
              </a>
              <a href="#petsitting" className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0">
                Pet-Sitting
              </a>
              <a href="#animal-wellbeing-title" className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0">
                Bien-être animal
              </a>
            </div>
          </nav>
          <a
            href="mailto:dogdate@netc.fr"
            className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600 text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            Nous écrire
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Colonne éditoriale Rennes Métropole */}
        <section className="lg:col-span-7 flex flex-col justify-between gap-8">
          <div>
            <p className="text-sm font-medium text-[#00897B] dark:text-[#4DB6AC] mb-3">
              Rennes Métropole · Communauté canine locale
            </p>
            <h1
              className="font-display text-4xl sm:text-5xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight leading-[1.08] mb-5"
              style={{ textWrap: 'balance' }}
            >
              Des balades complices et de vraies rencontres entre maîtres à Rennes.
            </h1>
            <p className="text-zinc-600 dark:text-zinc-300 text-base sm:text-lg leading-relaxed max-w-2xl">
              Retrouvez la communauté officielle DogDate sur le Web en temps réel : profils maîtres et chiens,
              affluence dans les parcs rennais, alertes terrain et entraide pet-sitting.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a
                href="https://forms.gle/mZujSYMF34VerkMz6"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <MessageSquarePlus className="w-4 h-4 shrink-0" />
                <span>Donner un retour de test</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                Votre avis nous aide à améliorer DogDate avant la sortie publique.
              </span>
            </div>
          </div>

          <div className="relative rounded-3xl overflow-hidden border border-zinc-200/80 dark:border-zinc-800 aspect-[16/9] bg-zinc-100 dark:bg-zinc-900">
            <img
              src="/src/assets/images/hero_rennes_dogs_1795694920779.jpg"
              alt="Promeneurs et chiens à Rennes au lever du soleil"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent flex items-end p-6">
              <div className="text-white">
                <p className="text-xs font-medium text-white/80 mb-1">
                  Parc du Thabor · Prairies Saint-Martin · Gayeulles
                </p>
                <p className="font-display text-lg sm:text-xl font-semibold">
                  Synchronisé en direct avec votre compte Android DogDate
                </p>
              </div>
            </div>
          </div>

          <div id="parcs" className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2 border-t border-zinc-200/80 dark:border-zinc-800">
            <div id="rencontres">
              <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm mb-1.5">
                <HeartHandshake className="w-4 h-4 text-[#FF5A5F]" />
                <span>Affinités canines</span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Filtrez par secteur rennais, gabarit, énergie du chien et échangez en direct.
              </p>
            </div>
            <div id="petsitting">
              <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm mb-1.5">
                <MapPin className="w-4 h-4 text-[#00897B]" />
                <span>Parcs & Entraide</span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Check-ins parcs, balades collectives, signalements terrain et offres de garde.
              </p>
            </div>
            <div id="assistance">
              <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold text-sm mb-1.5">
                <ShieldCheck className="w-4 h-4 text-[#00897B]" />
                <span>Données protégées</span>
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Vos coordonnées et justificatifs restent strictement privés, hors profil public.
              </p>
            </div>
          </div>
        </section>

        {/* Colonne Connexion */}
        <section className="lg:col-span-5 flex items-center">
          <div className="w-full bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-3xl p-6 sm:p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-100 mb-1">
                {mode === 'login' && 'Connexion à votre espace'}
                {mode === 'register' && 'Créer un compte DogDate'}
                {mode === 'reset' && 'Mot de passe oublié'}
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {mode === 'login' && 'Accédez à votre profil, vos matchs et la vie locale rennaise.'}
                {mode === 'register' && 'Rejoignez les propriétaires et passionnés de chiens à Rennes.'}
                {mode === 'reset' && 'Recevez un lien par e-mail pour définir un nouveau mot de passe.'}
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 text-sm text-zinc-900 dark:text-zinc-100 leading-relaxed"
              >
                <p className="font-semibold text-[#C9383D] dark:text-[#FF7A7E] mb-0.5">Connexion impossible</p>
                <p className="text-zinc-700 dark:text-zinc-300 text-xs sm:text-sm">{errorMsg}</p>
              </div>
            )}

            {infoMsg && (
              <div
                role="status"
                className="mb-5 p-3.5 rounded-xl bg-[#00897B]/10 border border-[#00897B]/30 text-sm text-zinc-900 dark:text-zinc-100 leading-relaxed"
              >
                <p className="font-semibold text-[#00695C] dark:text-[#4DB6AC] mb-0.5">E-mail envoyé</p>
                <p className="text-zinc-700 dark:text-zinc-300 text-xs sm:text-sm">{infoMsg}</p>
              </div>
            )}

            {mode !== 'reset' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleOAuth('google')}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-semibold text-zinc-800 dark:text-zinc-100 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-2H12z"
                      />
                    </svg>
                    Continuer avec Google
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleOAuth('github')}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-semibold text-zinc-800 dark:text-zinc-100 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.09.68-.22.68-.49 0-.24-.01-.89-.01-1.74-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.38 9.38 0 0112 6.84c.85 0 1.71.12 2.51.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.81 0 .27.18.59.69.49A10.26 10.26 0 0022 12.23C22 6.58 17.52 2 12 2z"
                      />
                    </svg>
                    GitHub
                  </button>
                </div>

                <div className="relative flex items-center justify-center my-5">
                  <div className="border-t border-zinc-200 dark:border-zinc-800 w-full" />
                  <span className="bg-white dark:bg-zinc-900 px-3 text-xs text-zinc-400 shrink-0">
                    ou par e-mail
                  </span>
                  <div className="border-t border-zinc-200 dark:border-zinc-800 w-full" />
                </div>
              </>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Prénom ou pseudo
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ex. Camille & Milo"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 focus:outline-none focus:border-[#FF5A5F] text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Adresse e-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="prenom@exemple.fr"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 focus:outline-none focus:border-[#FF5A5F] text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Mot de passe
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('reset');
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className="text-xs font-medium text-[#00897B] dark:text-[#4DB6AC] hover:underline cursor-pointer"
                      >
                        Mot de passe oublié ?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="6 caractères minimum"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 focus:outline-none focus:border-[#FF5A5F] text-sm text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>
                  {loading
                    ? 'Vérification en cours…'
                    : mode === 'login'
                      ? 'Se connecter'
                      : mode === 'register'
                        ? 'Créer mon compte'
                        : 'Envoyer le lien de réinitialisation'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-zinc-100 dark:border-zinc-800 flex flex-col gap-3 text-xs text-zinc-600 dark:text-zinc-400">
              {mode === 'login' ? (
                <p>
                  Nouveau à Rennes ?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="font-semibold text-[#FF5A5F] hover:underline cursor-pointer"
                  >
                    Créer un compte gratuitement
                  </button>
                </p>
              ) : (
                <p>
                  Vous avez déjà un compte ?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="font-semibold text-[#FF5A5F] hover:underline cursor-pointer"
                  >
                    Revenir à la connexion
                  </button>
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-zinc-500 dark:text-zinc-400">
                <p>
                  Besoin d’aide ?{' '}
                  <a
                    href="mailto:dogdate@netc.fr"
                    className="font-medium text-[#00897B] dark:text-[#4DB6AC] hover:underline"
                  >
                    dogdate@netc.fr
                  </a>
                  {' · '}
                  <a
                    href="https://forms.gle/mZujSYMF34VerkMz6"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#FF5A5F] hover:underline inline-flex items-center gap-1"
                  >
                    Retour de test
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </p>
                <button
                  type="button"
                  onClick={openPicker}
                  className="font-semibold text-zinc-700 dark:text-zinc-300 hover:text-[#FF5A5F] underline-offset-2 hover:underline cursor-pointer"
                >
                  Choisir le logo
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Section Bien-être de l'animal */}
        <section
          aria-labelledby="animal-wellbeing-title"
          className="lg:col-span-12 pt-8 border-t border-zinc-200/80 dark:border-zinc-800 space-y-6"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC] mb-1.5">
              Bien-être animal & équilibre maître–chien
            </p>
            <h2
              id="animal-wellbeing-title"
              className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Prendre soin de son chien profite autant à son équilibre qu’au vôtre.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <article className="bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 space-y-4">
              <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Ce que cela vous procure
              </h3>
              <ul className="space-y-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                <li>
                  <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">
                    Sérénité lors de vos absences :
                  </strong>{' '}
                  profiter d’une soirée, d’un dîner ou d’un déplacement l’esprit
                  libre en sachant votre chien entre de bonnes mains.
                </li>
                <li>
                  <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">
                    Vitalité et lien social :
                  </strong>{' '}
                  des sorties régulières dans les parcs rennais qui réduisent le
                  stress quotidien et favorisent les rencontres bienveillantes.
                </li>
                <li>
                  <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">
                    Complicité apaisée à la maison :
                  </strong>{' '}
                  retrouver un compagnon détendu et satisfait plutôt qu’agité par
                  l’ennui ou la solitude.
                </li>
              </ul>
            </article>

            <article className="bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-3xl p-6 sm:p-7 space-y-4">
              <h3 className="font-display text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Ce que cela procure à l’animal domestiqué
              </h3>
              <ul className="space-y-3 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                <li>
                  <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">
                    Réduction de l’anxiété de séparation :
                  </strong>{' '}
                  une présence humaine rassurante et le respect de ses routines
                  pendant vos soirées ou déplacements.
                </li>
                <li>
                  <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">
                    Socialisation positive et adaptée :
                  </strong>{' '}
                  des interactions choisies selon son gabarit, son âge et son
                  niveau d’énergie pour renforcer sa confiance.
                </li>
                <li>
                  <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">
                    Stimulation physique et mentale :
                  </strong>{' '}
                  des balades enrichissantes, de nouveaux repères olfactifs et un
                  meilleur équilibre comportemental au quotidien.
                </li>
              </ul>
            </article>
          </div>
        </section>
      </main>
    </div>
  );
};
