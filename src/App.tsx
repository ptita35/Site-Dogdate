import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  Compass,
  MessageCircle,
  MapPin,
  Briefcase,
  User as UserIcon,
  Shield,
  LogOut,
  ChevronDown,
  ListOrdered,
  ExternalLink,
  MessageSquarePlus,
  Moon,
  Sun,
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
import { BrandLockup, BrandMark, LogoPickerModal } from './components/BrandLogo';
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
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [banNotice, setBanNotice] = useState<string | null>(null);
  const [myProfile, setMyProfile] = useState<UserPrivateProfile | null>(null);

  const [space, setSpace] = useState<AppSpace>('user');
  const [section, setSection] = useState<UserSection>('discovery');
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(
    null
  );
  const [summaryOpen, setSummaryOpen] = useState(false);
  const summaryRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!summaryOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (summaryRef.current && !summaryRef.current.contains(e.target as Node)) {
        setSummaryOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSummaryOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [summaryOpen]);

  useEffect(() => {
    let active = true;
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (!user) {
        setFirebaseUser(null);
        setMyProfile(null);
        setSpace('user');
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF9F7] dark:bg-zinc-950 flex items-center justify-center p-6">
        <div className="text-center space-y-3 flex flex-col items-center">
          <BrandMark size="xl" />
          <p className="font-display text-2xl font-bold text-zinc-900 dark:text-zinc-100">DogDate</p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Chargement de votre espace Rennes Métropole…</p>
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

  const navItems: { id: UserSection; label: string; icon: React.ReactNode }[] = [
    { id: 'discovery', label: 'Découverte', icon: <Compass className="w-4 h-4" /> },
    { id: 'messages', label: 'Messagerie', icon: <MessageCircle className="w-4 h-4" /> },
    { id: 'parks', label: 'Parcs & Vie locale', icon: <MapPin className="w-4 h-4" /> },
    { id: 'petsitting', label: 'Pet-Sitting', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'profile', label: 'Mon Profil', icon: <UserIcon className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#FAF9F7] dark:bg-zinc-950 flex flex-col pb-20 md:pb-0 transition-colors">
      {/* Top Bar Contract : 3 zones strictes séparées par gap-8 */}
      <header className="w-full bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1 : Wordmark & logo unifiés */}
          <button
            type="button"
            onClick={() => {
              setSpace('user');
              setSection('discovery');
            }}
            className="cursor-pointer whitespace-nowrap shrink-0"
          >
            <BrandLockup size="sm" />
          </button>

          {/* Zone 2 : Sommaire, thème & liens de navigation texte épurés */}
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
                  aria-label="Sommaire de l'application"
                  className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-72 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-lg p-2 z-50 space-y-1"
                >
                  <p className="px-3 py-1.5 text-[11px] font-semibold text-zinc-400">
                    Sommaire DogDate
                  </p>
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
                          setSummaryOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#FF5A5F]/10 text-[#C9383D] dark:text-[#FF7A7E] font-semibold'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                          0{idx + 1}.
                        </span>
                        {item.icon}
                        <span className="truncate">
                          {item.id === 'petsitting'
                            ? 'Garde de chien & Soirées'
                            : item.label}
                        </span>
                      </button>
                    );
                  })}

                  <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      toggleTheme();
                      setSummaryOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-between cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      {isDark ? (
                        <Sun className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <Moon className="w-3.5 h-3.5 text-zinc-500" />
                      )}
                      {isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setSummaryOpen(false);
                      openPicker();
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 flex items-center justify-between cursor-pointer"
                  >
                    <span>Choisir le logo</span>
                  </button>

                  <a
                    href="https://forms.gle/mZujSYMF34VerkMz6"
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => setSummaryOpen(false)}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#00897B] dark:text-[#4DB6AC] hover:bg-[#00897B]/5 flex items-center justify-between"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      Retour de test
                    </span>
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
                    className={`py-1 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#FF5A5F] text-zinc-900 dark:text-zinc-100 font-semibold'
                        : 'border-transparent hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Zone 3 : Action principale unique */}
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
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
            <div className="flex items-center p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl">
              <button
                type="button"
                onClick={() => setSpace('user')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  space === 'supervisor'
                    ? 'bg-[#FF5A5F] text-white shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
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
            {section === 'parks' && (
              <ParksLocalView
                currentUid={firebaseUser.uid}
                myProfile={myProfile}
              />
            )}
            {section === 'petsitting' && (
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
              />
            )}
          </>
        )}
      </main>

      {/* Footer sobre */}
      <footer className="hidden md:block border-t border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 mt-12">
        <div className="max-w-7xl mx-auto px-6 py-5 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-3">
            <BrandMark size="xs" />
            <span>DogDate · Rennes Métropole</span>
          </div>
          <div className="flex items-center gap-5">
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

      {/* Barre de navigation mobile (respecte la limite <= 15% hauteur écran) */}
      <nav
        aria-label="Navigation mobile"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 items-center"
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
              className={`h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
                active ? 'text-[#FF5A5F]' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {item.icon}
              <span className="text-[10px] font-medium truncate max-w-[64px]">
                {item.id === 'parks' ? 'Parcs' : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LogoProvider>
          <DogDateAppContent />
          <LogoPickerModal />
        </LogoProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
