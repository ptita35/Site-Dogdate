import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Send, MessageCircle, ArrowLeft, Flag } from 'lucide-react';
import {
  db,
  formatFirestoreErrorMessage,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  formatDateFr,
  normalizeChatMessage,
  normalizeConversation,
  normalizeDatingProfile,
  toMillis,
  type UnknownRecord,
} from '../../lib/normalizers';
import {
  ChatMessage,
  Conversation,
  DatingProfile,
  UserPrivateProfile,
} from '../../types/dogdate';

interface MessagesViewProps {
  currentUid: string;
  myProfile: UserPrivateProfile | null;
  selectedConversationId: string | null;
  onSelectConversation: (id: string | null) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUid,
  myProfile,
  selectedConversationId,
  onSelectConversation,
}) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [profilesByUid, setProfilesByUid] = useState<Record<string, DatingProfile>>({});
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [sending, setSending] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedConvRef = useRef(selectedConversationId);
  selectedConvRef.current = selectedConversationId;
  const onSelectRef = useRef(onSelectConversation);
  onSelectRef.current = onSelectConversation;
  const didAutoSelectRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedConversationId]);

  useEffect(() => {
    const q = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', currentUid)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Conversation[] = [];
        snap.forEach((docSnap) => {
          list.push(
            normalizeConversation(docSnap.id, docSnap.data() as UnknownRecord)
          );
        });
        list.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
        setConversations(list);
        setLoadingConvs(false);

        if (!didAutoSelectRef.current && !selectedConvRef.current && list.length > 0) {
          didAutoSelectRef.current = true;
          onSelectRef.current(list[0].id);
        }
      },
      (err) => {
        setLoadingConvs(false);
        logFirestoreError(err, OperationType.LIST, 'conversations');
        setErrorMsg(
          formatFirestoreErrorMessage(
            err,
            'Impossible de charger vos discussions pour le moment.'
          )
        );
      }
    );

    const unsubProfiles = onSnapshot(
      collection(db, 'dating_profiles'),
      (snap) => {
        const map: Record<string, DatingProfile> = {};
        snap.forEach((d) => {
          const prof = normalizeDatingProfile(d.id, d.data() as UnknownRecord);
          map[prof.uid] = prof;
        });
        setProfilesByUid(map);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'dating_profiles');
      }
    );

    return () => {
      unsub();
      unsubProfiles();
    };
  }, [currentUid]);

  useEffect(() => {
    if (!selectedConversationId) {
      setMessages([]);
      return;
    }

    const unsub = onSnapshot(
      collection(db, 'conversations', selectedConversationId, 'messages'),
      (snap) => {
        const list: ChatMessage[] = [];
        snap.forEach((docSnap) => {
          list.push(
            normalizeChatMessage(docSnap.id, docSnap.data() as UnknownRecord)
          );
        });
        list.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
        setMessages(list);
      },
      (err) => {
        logFirestoreError(
          err,
          OperationType.LIST,
          `conversations/${selectedConversationId}/messages`
        );
        setErrorMsg(
          formatFirestoreErrorMessage(
            err,
            'Impossible de charger les messages de cette discussion.'
          )
        );
      }
    );

    return () => unsub();
  }, [selectedConversationId]);

  const resolvePartnerName = (conv: Conversation | null, otherId: string): string => {
    if (!otherId) return 'Membre DogDate';
    const fromConv = conv?.participantNames?.[otherId];
    if (fromConv && fromConv.trim() && fromConv !== 'Membre DogDate') {
      return fromConv;
    }
    const fromProfile = profilesByUid[otherId]?.displayName;
    if (fromProfile && fromProfile.trim()) {
      return fromProfile;
    }
    return fromConv || 'Membre DogDate';
  };

  const resolvePartnerPhoto = (otherId: string): string => {
    if (!otherId) return '';
    const prof = profilesByUid[otherId];
    return prof?.photoUrl || prof?.dogs?.[0]?.photoUrl || '';
  };

  const getInitials = (name: string): string => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'D';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  };

  const QUICK_STARTERS = [
    'Balade au Thabor cette semaine ?',
    'Dispo pour une sortie chien ?',
    'Mon chien est très sociable !',
  ];

  const activeConv = conversations.find((c) => c.id === selectedConversationId) || null;
  const partnerUid =
    activeConv?.participants.find((p) => p !== currentUid) || '';
  const partnerName = resolvePartnerName(activeConv, partnerUid);
  const partnerProfile = partnerUid ? profilesByUid[partnerUid] : undefined;
  const partnerPhoto = resolvePartnerPhoto(partnerUid);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !selectedConversationId) return;

    setSending(true);
    setErrorMsg(null);
    const now = new Date().toISOString();
    try {
      await addDoc(
        collection(db, 'conversations', selectedConversationId, 'messages'),
        {
          senderId: currentUid,
          senderName: myProfile?.displayName || 'Moi',
          text: clean.slice(0, 2000),
          createdAt: now,
        }
      );

      await updateDoc(doc(db, 'conversations', selectedConversationId), {
        lastMessage: clean.slice(0, 200),
        lastSenderId: currentUid,
        updatedAt: now,
      });

      setDraft('');
    } catch (err) {
      logFirestoreError(
        err,
        OperationType.CREATE,
        `conversations/${selectedConversationId}/messages`
      );
      setErrorMsg(
        formatFirestoreErrorMessage(err, 'Impossible d’envoyer ce message.')
      );
    } finally {
      setSending(false);
    }
  };

  const handleReportConversation = async () => {
    if (!partnerUid) return;
    setErrorMsg(null);
    try {
      await addDoc(collection(db, 'moderation_reports'), {
        reporterUid: currentUid,
        reporterName: myProfile?.displayName || 'Membre DogDate',
        reportedUid: partnerUid,
        reportedName: partnerName,
        reason: 'Signalement depuis la messagerie',
        details: `Conversation ${selectedConversationId}`,
        contextType: 'conversation',
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      setReportNotice('Signalement envoyé à la modération.');
      setTimeout(() => setReportNotice(null), 3000);
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'moderation_reports');
      setErrorMsg(
        formatFirestoreErrorMessage(
          err,
          'Impossible d’envoyer le signalement pour le moment.'
        )
      );
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-medium text-[#00897B] dark:text-[#4DB6AC] mb-1">
          Échanges privés en temps réel · Vos discussions avec vos matchs et membres
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100">
          Messagerie
        </h1>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 text-xs sm:text-sm text-[#C9383D] dark:text-[#FF7A7E] font-medium">
          {errorMsg}
        </div>
      )}

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        {/* Liste des conversations */}
        <aside
          className={`lg:col-span-4 border-b lg:border-b-0 lg:border-r border-zinc-200 dark:border-zinc-800 ${
            selectedConversationId ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="p-4 border-b border-zinc-100 dark:border-zinc-800">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Vos discussions ({conversations.length})
            </h2>
          </div>

          {loadingConvs ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-zinc-100 dark:bg-zinc-800 animate-pulse" />
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-8 text-center">
              <MessageCircle className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mx-auto mb-3" />
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                Aucune conversation active
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Likez un profil ou démarrez un échange depuis l’onglet Découverte.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {conversations.map((conv) => {
                const otherId = conv.participants.find((id) => id !== currentUid) || '';
                const name = resolvePartnerName(conv, otherId);
                const photo = resolvePartnerPhoto(otherId);
                const isSelected = conv.id === selectedConversationId;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'bg-[#FF5A5F]/10'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    {photo ? (
                      <img
                        src={photo}
                        alt={name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#FF5A5F]/15 text-[#FF5A5F] font-display text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(name)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {name}
                        </span>
                        {conv.updatedAt && (
                          <span className="text-[11px] text-zinc-400 tabular-nums shrink-0">
                            {formatDateFr(conv.updatedAt, 'shortDate', '')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {conv.lastMessage || 'Démarrer la conversation'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Fil de discussion */}
        <section
          className={`lg:col-span-8 flex flex-col justify-between ${
            !selectedConversationId ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {activeConv ? (
            <>
              <div className="px-5 py-3.5 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectConversation(null)}
                    className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-700 dark:text-zinc-200 cursor-pointer"
                    aria-label="Retour aux discussions"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  {partnerPhoto ? (
                    <img
                      src={partnerPhoto}
                      alt={partnerName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[#FF5A5F]/15 text-[#FF5A5F] font-display text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(partnerName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-100 truncate">
                      {partnerName}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {partnerProfile?.sector || 'Rennes Métropole'}
                      {partnerProfile?.dogs?.[0]?.name
                        ? ` · Avec ${partnerProfile.dogs[0].name}`
                        : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleReportConversation()}
                  className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 hover:border-[#FF5A5F]/40 hover:text-[#FF5A5F] text-xs font-medium text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Signaler
                </button>
              </div>

              {reportNotice && (
                <div className="px-5 py-2 bg-[#00897B]/10 text-[#00695C] dark:text-[#4DB6AC] text-xs font-medium">
                  {reportNotice}
                </div>
              )}

              <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[420px] bg-[#FAF9F7]/60 dark:bg-zinc-950/60">
                {messages.length === 0 ? (
                  <div className="text-center py-8 space-y-4">
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Aucun message pour le moment. Proposez une balade au Thabor ou aux Prairies Saint-Martin !
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {QUICK_STARTERS.map((starter) => (
                        <button
                          key={starter}
                          type="button"
                          onClick={() => setDraft(starter)}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-[#00897B] hover:text-[#00897B] dark:hover:text-[#4DB6AC] text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer"
                        >
                          {starter}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === currentUid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isMine ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                            isMine
                              ? 'bg-[#FF5A5F] text-white'
                              : 'bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {msg.text}
                        </div>
                        <span className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1 tabular-nums">
                          {formatDateFr(msg.createdAt, 'time', '')}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="p-4 border-t border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex flex-wrap sm:flex-nowrap items-center gap-3"
              >
                <input
                  type="text"
                  maxLength={2000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Écrire un message…"
                  className="flex-1 min-w-[180px] min-h-[44px] px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 text-sm focus:outline-none focus:border-[#FF5A5F]"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  Envoyer
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Sélectionnez une discussion pour lire et envoyer des messages en temps réel.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
