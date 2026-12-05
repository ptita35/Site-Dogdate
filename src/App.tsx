import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  Compass,
  MessageCircle,
  MapPin,
  Briefcase,
  SlidersHorizontal,
  Shield,
  LogOut,
  Menu,
  X,
  ExternalLink,
  MessageSquarePlus,
  Moon,
  Sun,
  Sparkles,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, db, logFirestoreError, OperationType } from './lib/firebase';
import {
  normalizeDatingProfile,
  normalizeUserPrivateProfile,
  type UnknownRecord,
} from './lib/normalizers';
import { checkUserBanned } from './lib/security';
import { DatingProfile, UserPrivateProfile } from './types/dogdate';
import { LogoProvider, useBrandLogo } from './contexts/LogoContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { UiModeProvider, useUiMode } from './contexts/UiModeContext';
import { BrandLockup, BrandMark, LogoPickerModal } from './components/BrandLogo';
import { OnboardingModal } from './components/OnboardingModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { DiscoveryView } from './components/user/DiscoveryView';
import { MessagesView } from './components/user/MessagesView';
import { ParksLocalView } from './components/user/ParksLocalView';
import { PetSittingView } from './components/user/PetSittingView';
import { ProfileSupportView } from './components/user/ProfileSupportView';
import { SupervisorConsole } from './components/supervisor/SupervisorConsole';

type UserSection = 'discovery' | 'messages' | 'parks' | 'petsitting' | 'profile';
type AppSpace = 'user' | 'supervisor';

function DogDateAppContent() {
  const { openPicker } = useBrandLogo();
  const { isDark, toggleTheme } = useTheme();
  const { isSimplified, setUiMode } = useUiMode();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [banNotice, setBanNotice] = useState<string | null>(null);
  const [myProfile, setMyProfile] = useState<UserPrivateProfile | null>(null);

  const [space, setSpace] = useState<AppSpace>('user');
  const [section, setSection] = useState<UserSection>('discovery');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(
    null
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  // En mode simplifié, on revient automatiquement à l'accueil Rencontres si l'utilisateur était sur Parcs/Garde
  useEffect(() => {
    if (isSimplified && (section === 'parks' || section === 'petsitting')) {
      setSection('discovery');
    }
  }, [isSimplified, section]);

  useEffect(() => {
    let active = true;
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (!user) {
        setFirebaseUser(null);
        setMyProfile(null);
        setSpace('user');
        setOnboardingOpen(false);
        setAuthReady(true);
        return;
      }

      const ban = await checkUserBanned({
        uid: user.uid,
        email: user.email,
      });
      if (!active) return;
      if (ban.banned) {
        await signOut(auth);
        setBanNotice(
          ban.reason ||
            'Votre accès à DogDate est suspendu. Contactez dogdate@netc.fr pour plus d’informations.'
        );
        setFirebaseUser(null);
        setMyProfile(null);
        setAuthReady(true);
        return;
      }

      setBanNotice(null);
      setFirebaseUser(user);
      setAuthReady(true);
    });

    return () => {
      active = false;
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    let latestPrivate: UnknownRecord | null = null;
    let latestDating: DatingProfile | null = null;

    const recomputeProfile = async () => {
      if (!active) return;
      if (latestPrivate === null && latestDating === null) {
        setMyProfile(
          normalizeUserPrivateProfile(firebaseUser.uid, null, {
            authUser: firebaseUser,
          })
        );
        return;
      }

      const profile = normalizeUserPrivateProfile(firebaseUser.uid, latestPrivate, {
        authUser: firebaseUser,
        fallbackDating: latestDating,
      });

      if (profile.isBanned) {
        await signOut(auth);
        if (active) {
          setBanNotice(
            'Votre compte DogDate a été suspendu. Contactez dogdate@netc.fr.'
          );
        }
        return;
      }

      if (profile.phoneNumber) {
        const phoneBan = await checkUserBanned({
          phoneNumber: profile.phoneNumber,
        });
        if (!active) return;
        if (phoneBan.banned) {
          await signOut(auth);
          setBanNotice(
            phoneBan.reason ||
              'Ce numéro de téléphone est suspendu. Contactez dogdate@netc.fr.'
          );
          return;
        }
      }

      if (active) {
        setMyProfile(profile);
      }
    };

    const unsubProfile = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        latestPrivate = snap.exists() ? (snap.data() as UnknownRecord) : null;
        void recomputeProfile();
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
      }
    );

    const unsubDating = onSnapshot(
      doc(db, 'dating_profiles', firebaseUser.uid),
      (snap) => {
        latestDating = snap.exists()
          ? normalizeDatingProfile(snap.id, snap.data() as UnknownRecord)
          : null;
        void recomputeProfile();
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, `dating_profiles/${firebaseUser.uid}`);
      }
    );

    return () => {
      active = false;
      unsubProfile();
      unsubDating();
    };
  }, [firebaseUser]);

  // Déclenchement automatique de l'assistant de bienvenue + choix du logo après création de compte
  useEffect(() => {
    if (!firebaseUser) return;
    try {
      const justRegisteredUid = window.localStorage.getItem('dogdate_just_registered_uid');
      const onboardingDone = window.localStorage.getItem(
        `dogdate_onboarding_done_${firebaseUser.uid}`
      );
      if (justRegisteredUid === firebaseUser.uid) {
        setOnboardingOpen(true);
        return;
      }
      if (
        !onboardingDone &&
        myProfile &&
        !myProfile.bio &&
        (!myProfile.dogs || myProfile.dogs.length === 0)
      ) {
        setOnboardingOpen(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [firebaseUser, myProfile]);

  const handleCompleteOnboarding = () => {
    if (firebaseUser) {
      try {
        window.localStorage.setItem(`dogdate_onboarding_done_${firebaseUser.uid}`, '1');
        window.localStorage.removeItem('dogdate_just_registered_uid');
      } catch {
        // Ignore storage errors
      }
    }
    setOnboardingOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] dark:bg-zinc-950 flex items-center justify-center p-6">
        <div className="text-center space-y-3 flex flex-col items-center">
          <BrandMark size="xl" />
          <p className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-100">
            DogDate
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Chargement de votre espace Rennes Métropole…
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate externalBanMessage={banNotice} />;
  }

  const isSupervisor =
    firebaseUser.email?.toLowerCase() === ADMIN_EMAIL &&
    firebaseUser.emailVerified;

  const handleOpenConversation = (conversationId: string) => {
    setSelectedConversationId(conversationId);
    setSpace('user');
    setSection('messages');
  };

  const allNavItems: {
    id: UserSection;
    label: string;
    mobileLabel: string;
    icon: React.ReactNode;
    simplified: boolean;
  }[] = [
    {
      id: 'discovery',
      label: isSimplified ? 'Rencontres' : 'Découverte',
      mobileLabel: 'Rencontres',
      icon: <Compass className="w-4 h-4 shrink-0" />,
      simplified: true,
    },
    {
      id: 'messages',
      label: 'Messagerie',
      mobileLabel: 'Messages',
      icon: <MessageCircle className="w-4 h-4 shrink-0" />,
      simplified: true,
    },
    {
      id: 'parks',
      label: 'Parcs & Vie locale',
      mobileLabel: 'Parcs',
      icon: <MapPin className="w-4 h-4 shrink-0" />,
      simplified: false,
    },
    {
      id: 'petsitting',
      label: 'Garde de chien',
      mobileLabel: 'Garde',
      icon: <Briefcase className="w-4 h-4 shrink-0" />,
      simplified: false,
    },
    {
      id: 'profile',
      label: 'Paramètres / Profil',
      mobileLabel: 'Paramètres',
      icon: <SlidersHorizontal className="w-4 h-4 shrink-0" />,
      simplified: true,
    },
  ];

  const navItems = isSimplified
    ? allNavItems.filter((item) => item.simplified)
    : allNavItems;

  return (
    <div className="min-h-screen bg-[#FAF9F7] dark:bg-zinc-950 flex flex-col pb-24 md:pb-0 transition-colors">
      {/* Barre supérieure : menu 3 lignes en haut à gauche, aucune option Profil en haut à droite */}
      <header className="w-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-[3.75rem] py-2 flex flex-wrap items-center justify-between gap-3 sm:gap-6">
          {/* Zone gauche : Menu 3 lignes + Logo */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Ouvrir le menu et le sommaire"
                onClick={() => setMenuOpen((prev) => !prev)}
                className={`min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-xl border inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 ${
                  menuOpen
                    ? 'border-[#FF5A5F] bg-[#FF5A5F]/10 text-[#C9383D] dark:text-[#FF7A7E]'
                    : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-100'
                }`}
              >
                {menuOpen ? (
                  <X className="w-5 h-5" />
                ) : (
                  <Menu className="w-5 h-5" />
                )}
                <span className="hidden sm:inline text-xs font-semibold">Menu</span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="Menu et sommaire de l'application"
                  className="absolute left-0 mt-2 w-[min(21rem,calc(100vw-1.5rem))] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-2.5 z-50 space-y-1.5"
                >
                  <div className="px-3 py-1.5 flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      Sommaire DogDate
                    </p>
                    <span className="text-[11px] font-semibold text-[#00897B] dark:text-[#4DB6AC]">
                      {isSimplified ? 'Mode Simplifié' : 'Mode Basique'}
                    </span>
                  </div>

                  {navItems.map((item, idx) => {
                    const active = space === 'user' && section === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setSpace('user');
                          setSection(item.id);
                          setMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2.5 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FF5A5F]/10 text-[#C9383D] dark:text-[#FF7A7E] font-semibold'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">
                          0{idx + 1}.
                        </span>
                        {item.icon}
                        <span className="break-words">{item.label}</span>
                      </button>
                    );
                  })}

                  <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />

                  <div className="px-2 py-1.5 space-y-1.5">
                    <p className="px-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      Simplicité d’affichage
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setUiMode('basic')}
                        className={`px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          !isSimplified
                            ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        Basique
                      </button>
                      <button
                        type="button"
                        onClick={() => setUiMode('simplified')}
                        className={`px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          isSimplified
                            ? 'bg-[#00897B] text-white shadow-sm'
                            : 'text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        Simplifié
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      toggleTheme();
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-between cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      {isDark ? (
                        <Sun className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Moon className="w-4 h-4 text-zinc-500" />
                      )}
                      {isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      openPicker();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>Choisir le logo de l’app</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setOnboardingOpen(true);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[#FF5A5F] shrink-0" />
                    <span>Récapitulatif & assistant d’accueil</span>
                  </button>

                  <a
                    href="https://forms.gle/mZujSYMF34VerkMz6"
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC] hover:bg-[#00897B]/5 flex items-center justify-between"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MessageSquarePlus className="w-4 h-4 shrink-0" />
                      Retour de test
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setSpace('user');
                setSection('discovery');
              }}
              className="cursor-pointer shrink-0"
            >
              <BrandLockup size="sm" />
            </button>
          </div>

          {/* Zone centrale : Navigation texte sur grand écran */}
          <nav
            aria-label="Navigation principale"
            className="hidden lg:flex flex-wrap items-center gap-5 text-sm font-medium text-zinc-600 dark:text-zinc-300"
          >
            {navItems.map((item) => {
              const active = space === 'user' && section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSpace('user');
                    setSection(item.id);
                  }}
                  className={`py-1 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#FF5A5F] text-zinc-900 dark:text-zinc-100 font-semibold'
                      : 'border-transparent hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone droite : uniquement Déconnexion (aucun lien Profil en haut à droite) */}
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Déconnexion</span>
          </button>
        </div>
      </header>

      {/* Barre d'espace Superviseur (visible uniquement pour servicesp12345@gmail.com vérifié) */}
      {isSupervisor && (
        <div className="bg-white dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Espace actif :{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">
                {space === 'supervisor' ? 'Console Superviseur' : 'Espace Utilisateurs'}
              </strong>
            </p>
            <div className="flex flex-wrap items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => setSpace('user')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  space === 'user'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Espace Utilisateurs
              </button>
              <button
                type="button"
                onClick={() => setSpace('supervisor')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  space === 'supervisor'
                    ? 'bg-[#FF5A5F] text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Shield className="w-3.5 h-3.5 shrink-0" />
                Console Superviseur
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contenu principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {space === 'supervisor' && isSupervisor ? (
          <SupervisorConsole firebaseUser={firebaseUser} />
        ) : (
          <>
            {section === 'discovery' && (
              <DiscoveryView
                currentUid={firebaseUser.uid}
                myProfile={myProfile}
                onOpenConversation={handleOpenConversation}
              />
            )}
            {section === 'messages' && (
              <MessagesView
                currentUid={firebaseUser.uid}
                myProfile={myProfile}
                selectedConversationId={selectedConversationId}
                onSelectConversation={setSelectedConversationId}
              />
            )}
            {section === 'parks' && !isSimplified && (
              <ParksLocalView
                currentUid={firebaseUser.uid}
                myProfile={myProfile}
              />
            )}
            {section === 'petsitting' && !isSimplified && (
              <PetSittingView
                currentUid={firebaseUser.uid}
                myProfile={myProfile}
                onOpenConversation={handleOpenConversation}
              />
            )}
            {section === 'profile' && (
              <ProfileSupportView
                firebaseUser={firebaseUser}
                myProfile={myProfile}
                onOpenOnboarding={() => setOnboardingOpen(true)}
              />
            )}
          </>
        )}
      </main>

      {/* Footer sobre */}
      <footer className="hidden md:block border-t border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 mt-12">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-3">
            <BrandMark size="xs" />
            <span>
              DogDate · Rennes Métropole ·{' '}
              {isSimplified ? 'Mode Simplifié' : 'Mode Basique'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="https://forms.gle/mZujSYMF34VerkMz6"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#00897B] dark:text-[#4DB6AC] hover:underline transition-colors"
            >
              Retour de test
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              {isDark ? 'Mode clair' : 'Mode sombre'}
            </button>
            <button
              type="button"
              onClick={openPicker}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
            >
              Choisir le logo
            </button>
            <a
              href="mailto:dogdate@netc.fr"
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              Assistance : dogdate@netc.fr
            </a>
          </div>
        </div>
      </footer>

      {/* Barre de navigation mobile adaptable aux grandes polices système */}
      <nav
        aria-label="Navigation mobile"
        className={`md:hidden fixed bottom-0 left-0 right-0 z-40 min-h-[4rem] bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid items-stretch ${
          isSimplified ? 'grid-cols-3' : 'grid-cols-5'
        }`}
      >
        {navItems.map((item) => {
          const active = space === 'user' && section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSpace('user');
                setSection(item.id);
              }}
              className={`min-h-[4rem] px-1 py-1.5 flex flex-col items-center justify-center gap-1 cursor-pointer text-center ${
                active ? 'text-[#FF5A5F] font-semibold' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {item.icon}
              <span
                className={`${
                  isSimplified ? 'text-xs' : 'text-[10px]'
                } font-medium leading-tight break-words`}
              >
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>

      <OnboardingModal
        open={onboardingOpen}
        userName={myProfile?.firstName || firebaseUser.displayName?.split(' ')[0]}
        onComplete={handleCompleteOnboarding}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <UiModeProvider>
          <LogoProvider>
            <DogDateAppContent />
            <LogoPickerModal />
          </LogoProvider>
        </UiModeProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
