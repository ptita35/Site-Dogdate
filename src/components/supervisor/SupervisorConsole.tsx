import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  Users,
  ShieldAlert,
  Eye,
  ShieldCheck,
  Ban,
  Megaphone,
  Sparkles,
  Check,
  X,
  Send,
  Trash2,
  Search,
  Clock,
  AlertTriangle,
  ArrowRight,
  LifeBuoy,
  Image as ImageIcon,
  MessageCircle,
} from 'lucide-react';
import { useBrandLogo } from '../../contexts/LogoContext';
import { BrandMark } from '../BrandLogo';
import {
  ADMIN_EMAIL,
  db,
  formatFirestoreErrorMessage,
  logFirestoreError,
  OperationType,
} from '../../lib/firebase';
import {
  formatDateFr,
  normalizeAdminAnnouncement,
  normalizeBannedUser,
  normalizeDatingProfile,
  normalizeLostDogAlert,
  normalizeModerationReport,
  normalizeSupportRequest,
  normalizeSurveillanceActivityLog,
  normalizeSurveillanceProfile,
  normalizeUserPrivateProfile,
  toMillis,
  type UnknownRecord,
} from '../../lib/normalizers';
import {
  hashEmailIdentifier,
  hashPhoneIdentifier,
  normalizePhoneForBan,
} from '../../lib/security';
import {
  AdminAnnouncement,
  BannedUser,
  DatingProfile,
  GeminiAuditReport,
  LostDogAlert,
  ModerationReport,
  SupportRequest,
  SurveillanceActivityLog,
  SurveillanceProfile,
  UserPrivateProfile,
} from '../../types/dogdate';

interface SupervisorConsoleProps {
  firebaseUser: User;
}

type SupervisorTab =
  | 'overview'
  | 'members'
  | 'reports'
  | 'surveillance'
  | 'certifications'
  | 'bans'
  | 'operations';

export const SupervisorConsole: React.FC<SupervisorConsoleProps> = ({
  firebaseUser,
}) => {
  const { openPicker } = useBrandLogo();
  const isAuthorized =
    firebaseUser.email?.toLowerCase() === ADMIN_EMAIL &&
    firebaseUser.emailVerified;

  const [tab, setTab] = useState<SupervisorTab>('overview');

  // Données temps réel Firestore
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [surveillances, setSurveillances] = useState<SurveillanceProfile[]>([]);
  const [selectedSurvId, setSelectedSurvId] = useState<string | null>(null);
  const [activityLogs, setActivityLogs] = useState<SurveillanceActivityLog[]>([]);
  const [rawUsersMap, setRawUsersMap] = useState<Record<string, UnknownRecord>>({});
  const [datingProfilesMap, setDatingProfilesMap] = useState<
    Record<string, DatingProfile>
  >({});
  const [inspectedMember, setInspectedMember] = useState<UserPrivateProfile | null>(null);
  const [bannedUsers, setBannedUsers] = useState<BannedUser[]>([]);
  const [tickets, setTickets] = useState<SupportRequest[]>([]);
  const [lostAlerts, setLostAlerts] = useState<LostDogAlert[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([]);

  // Filtres & recherche
  const [memberSearch, setMemberSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState<
    'all' | 'active' | 'paused' | 'certified' | 'banned'
  >('all');
  const [reportFilter, setReportFilter] = useState<
    'pending' | 'resolved' | 'dismissed' | 'all'
  >('pending');
  const [reportSearch, setReportSearch] = useState('');
  const [certFilter, setCertFilter] = useState<
    'pending' | 'approved' | 'rejected' | 'all'
  >('pending');
  const [ticketFilter, setTicketFilter] = useState<
    'open' | 'in_progress' | 'resolved' | 'all'
  >('open');
  const [banSearch, setBanSearch] = useState('');

  // Formulaires Surveillance 14 jours + IA
  const [survUserId, setSurvUserId] = useState('');
  const [survName, setSurvName] = useState('');
  const [survReason, setSurvReason] = useState('');
  const [logAction, setLogAction] = useState('');
  const [logDetails, setLogDetails] = useState('');
  const [logSeverity, setLogSeverity] = useState<'low' | 'medium' | 'high'>(
    'medium'
  );
  const [auditLoading, setAuditLoading] = useState(false);

  // Formulaire Bannissement
  const [banUid, setBanUid] = useState('');
  const [banEmail, setBanEmail] = useState('');
  const [banPhone, setBanPhone] = useState('');
  const [banReason, setBanReason] = useState('');

  // Certifications & Tickets & Annonces
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annPriority, setAnnPriority] = useState<'info' | 'important' | 'urgent'>(
    'info'
  );

  // Assistant IA (annonces, support, messages privés) & Messagerie privée superviseur
  const [aiDraftLoadingKey, setAiDraftLoadingKey] = useState<string | null>(null);
  const [pmTargetUid, setPmTargetUid] = useState('');
  const [pmContextReason, setPmContextReason] = useState('');
  const [pmText, setPmText] = useState('');
  const [pmSending, setPmSending] = useState(false);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthorized) return;

    const unsubReports = onSnapshot(
      collection(db, 'moderation_reports'),
      (snap) => {
        const list: ModerationReport[] = [];
        snap.forEach((d) =>
          list.push(normalizeModerationReport(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setReports(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'moderation_reports')
    );

    const unsubSurv = onSnapshot(
      collection(db, 'surveillance_profiles'),
      (snap) => {
        const list: SurveillanceProfile[] = [];
        snap.forEach((d) =>
          list.push(normalizeSurveillanceProfile(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setSurveillances(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'surveillance_profiles')
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const map: Record<string, UnknownRecord> = {};
        snap.forEach((d) => {
          map[d.id] = d.data() as UnknownRecord;
        });
        setRawUsersMap(map);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'users');
        setErrorMsg(
          formatFirestoreErrorMessage(
            err,
            'Lecture partielle des comptes utilisateurs (vérifiez les droits superviseur).'
          )
        );
      }
    );

    const unsubDating = onSnapshot(
      collection(db, 'dating_profiles'),
      (snap) => {
        const map: Record<string, DatingProfile> = {};
        snap.forEach((d) => {
          map[d.id] = normalizeDatingProfile(d.id, d.data() as UnknownRecord);
        });
        setDatingProfilesMap(map);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'dating_profiles')
    );

    const unsubBans = onSnapshot(
      collection(db, 'banned_users'),
      (snap) => {
        const list: BannedUser[] = [];
        snap.forEach((d) =>
          list.push(normalizeBannedUser(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setBannedUsers(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'banned_users')
    );

    const unsubTickets = onSnapshot(
      collection(db, 'support_requests'),
      (snap) => {
        const list: SupportRequest[] = [];
        snap.forEach((d) =>
          list.push(normalizeSupportRequest(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setTickets(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'support_requests')
    );

    const unsubLost = onSnapshot(
      collection(db, 'lost_dog_alerts'),
      (snap) => {
        const list: LostDogAlert[] = [];
        snap.forEach((d) =>
          list.push(normalizeLostDogAlert(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setLostAlerts(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'lost_dog_alerts')
    );

    const unsubAnn = onSnapshot(
      collection(db, 'admin_announcements'),
      (snap) => {
        const list: AdminAnnouncement[] = [];
        snap.forEach((d) =>
          list.push(normalizeAdminAnnouncement(d.id, d.data() as UnknownRecord))
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setAnnouncements(list);
      },
      (err) => logFirestoreError(err, OperationType.LIST, 'admin_announcements')
    );

    return () => {
      unsubReports();
      unsubSurv();
      unsubUsers();
      unsubDating();
      unsubBans();
      unsubTickets();
      unsubLost();
      unsubAnn();
    };
  }, [isAuthorized]);

  useEffect(() => {
    if (!isAuthorized || !selectedSurvId) {
      setActivityLogs([]);
      return;
    }

    const unsub = onSnapshot(
      collection(db, 'surveillance_profiles', selectedSurvId, 'activity_logs'),
      (snap) => {
        const list: SurveillanceActivityLog[] = [];
        snap.forEach((d) =>
          list.push(
            normalizeSurveillanceActivityLog(d.id, d.data() as UnknownRecord)
          )
        );
        list.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setActivityLogs(list);
      },
      (err) =>
        logFirestoreError(
          err,
          OperationType.LIST,
          `surveillance_profiles/${selectedSurvId}/activity_logs`
        )
    );

    return () => unsub();
  }, [isAuthorized, selectedSurvId]);

  // Fusionne `users` et `dating_profiles` pour récupérer 100 % des informations (nom, chien, secteur, photo…)
  const usersList = useMemo(() => {
    const allUids = new Set([
      ...Object.keys(rawUsersMap),
      ...Object.keys(datingProfilesMap),
    ]);
    const list: UserPrivateProfile[] = [];
    allUids.forEach((uid) => {
      list.push(
        normalizeUserPrivateProfile(uid, rawUsersMap[uid] || null, {
          fallbackDating: datingProfilesMap[uid] || null,
        })
      );
    });
    list.sort((a, b) =>
      String(a.displayName || '').localeCompare(String(b.displayName || ''), 'fr')
    );
    return list;
  }, [rawUsersMap, datingProfilesMap]);

  const usersByUid = useMemo(() => {
    const map: Record<string, UserPrivateProfile> = {};
    usersList.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [usersList]);

  const notify = (msg: string) => {
    setErrorMsg(null);
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  // Actions Modération
  const handleUpdateReportStatus = async (
    id: string,
    status: ModerationReport['status']
  ) => {
    try {
      await updateDoc(doc(db, 'moderation_reports', id), { status });
      notify(`Signalement mis à jour (${status}).`);
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `moderation_reports/${id}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de mettre à jour ce signalement.'));
    }
  };

  // Actions Surveillance 14 jours
  const startSurveillanceFor = async (
    userId: string,
    displayName: string,
    reason: string
  ) => {
    const start = new Date();
    const end = new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000);
    try {
      await setDoc(
        doc(db, 'surveillance_profiles', userId),
        {
          userId,
          displayName: displayName || 'Utilisateur',
          reason: reason.slice(0, 500),
          status: 'active',
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          createdAt: start.toISOString(),
        },
        { merge: true }
      );
      await addDoc(
        collection(db, 'surveillance_profiles', userId, 'activity_logs'),
        {
          action: 'Ouverture surveillance 14 jours',
          details: reason,
          severity: 'medium',
          createdBy: firebaseUser.email || ADMIN_EMAIL,
          createdAt: start.toISOString(),
        }
      );
      setSelectedSurvId(userId);
      setTab('surveillance');
      notify(`Surveillance 14 jours activée pour ${displayName || userId}.`);
    } catch (err) {
      logFirestoreError(
        err,
        OperationType.WRITE,
        `surveillance_profiles/${userId}`
      );
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible d’activer la surveillance 14 jours.'));
    }
  };

  const handleCreateSurveillance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!survUserId.trim() || !survReason.trim()) return;
    const matched = usersList.find((u) => u.uid === survUserId.trim());
    await startSurveillanceFor(
      survUserId.trim(),
      survName.trim() || matched?.displayName || survUserId.trim(),
      survReason.trim()
    );
    setSurvUserId('');
    setSurvName('');
    setSurvReason('');
  };

  const handleUpdateSurveillanceStatus = async (
    surv: SurveillanceProfile,
    nextStatus: SurveillanceProfile['status'],
    extendDays?: number
  ) => {
    try {
      const updates: Record<string, unknown> = { status: nextStatus };
      if (extendDays) {
        const base = Math.max(Date.now(), new Date(surv.endDate).getTime());
        updates.endDate = new Date(
          base + extendDays * 24 * 60 * 60 * 1000
        ).toISOString();
      }
      await updateDoc(doc(db, 'surveillance_profiles', surv.userId), updates);
      await addDoc(
        collection(db, 'surveillance_profiles', surv.userId, 'activity_logs'),
        {
          action: extendDays
            ? `Prolongation de ${extendDays} jours`
            : `Statut dossier : ${nextStatus}`,
          details: `Action effectuée par ${firebaseUser.email || ADMIN_EMAIL}`,
          severity: nextStatus === 'escalated' ? 'high' : 'low',
          createdBy: firebaseUser.email || ADMIN_EMAIL,
          createdAt: new Date().toISOString(),
        }
      );
      notify(
        extendDays
          ? `Surveillance prolongée de ${extendDays} jours.`
          : `Dossier mis à jour (${nextStatus}).`
      );
    } catch (err) {
      logFirestoreError(
        err,
        OperationType.UPDATE,
        `surveillance_profiles/${surv.userId}`
      );
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de mettre à jour ce dossier.'));
    }
  };

  const handleAddActivityLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSurvId || !logAction.trim()) return;
    try {
      await addDoc(
        collection(db, 'surveillance_profiles', selectedSurvId, 'activity_logs'),
        {
          action: logAction.trim().slice(0, 120),
          details: logDetails.trim().slice(0, 1000),
          severity: logSeverity,
          createdBy: firebaseUser.email || ADMIN_EMAIL,
          createdAt: new Date().toISOString(),
        }
      );
      setLogAction('');
      setLogDetails('');
      notify('Observation ajoutée au journal 14 jours.');
    } catch (err) {
      logFirestoreError(
        err,
        OperationType.CREATE,
        `surveillance_profiles/${selectedSurvId}/activity_logs`
      );
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible d’ajouter cette observation.'));
    }
  };

  const handleRunGeminiAudit = async (surv: SurveillanceProfile) => {
    setAuditLoading(true);
    setErrorMsg(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      const targetUser = usersList.find((u) => u.uid === surv.userId);
      const relatedReports = reports
        .filter((r) => r.reportedUid === surv.userId)
        .map((r) => ({
          reason: r.reason,
          details: r.details,
          status: r.status,
          createdAt: r.createdAt,
        }));

      const res = await fetch('/api/supervisor/gemini-audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          userId: surv.userId,
          displayName: surv.displayName,
          surveillanceReason: surv.reason,
          startDate: surv.startDate,
          endDate: surv.endDate,
          profileSummary: targetUser
            ? {
                sector: targetUser.sector,
                certifiedMaster: targetUser.certifiedMaster,
                dogsCount: targetUser.dogs?.length || 0,
                isPaused: targetUser.isPaused,
              }
            : {},
          activityLogs: activityLogs.map((l) => ({
            action: l.action,
            details: l.details,
            severity: l.severity,
            createdAt: l.createdAt,
          })),
          relatedReports,
        }),
      });

      const payload = (await res.json()) as {
        audit?: GeminiAuditReport;
        error?: string;
      };
      if (!res.ok || !payload.audit) {
        throw new Error(payload.error || 'Échec de l’audit Gemini.');
      }

      await updateDoc(doc(db, 'surveillance_profiles', surv.userId), {
        lastAiAudit: payload.audit,
      });

      notify('Audit IA complet (Gemini) généré et sauvegardé.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossible de lancer l’audit IA.'
      );
    } finally {
      setAuditLoading(false);
    }
  };

  // Actions Certifications Maître
  const handleApproveCert = async (user: UserPrivateProfile) => {
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        certifiedMaster: true,
        certificationStatus: 'approved',
        certificationReviewedBy: firebaseUser.email || ADMIN_EMAIL,
        certificationRejectionReason: '',
        updatedAt: new Date().toISOString(),
      });
      await setDoc(
        doc(db, 'dating_profiles', user.uid),
        { certifiedMaster: true, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      notify(`Certification Maître validée pour ${user.displayName}.`);
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de valider cette certification.'));
    }
  };

  const handleRejectCert = async (user: UserPrivateProfile) => {
    const reason =
      (rejectReasons[user.uid] || '').trim() ||
      'Justificatif incomplet ou illisible.';
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        certifiedMaster: false,
        certificationStatus: 'rejected',
        certificationReviewedBy: firebaseUser.email || ADMIN_EMAIL,
        certificationRejectionReason: reason.slice(0, 500),
        updatedAt: new Date().toISOString(),
      });
      await setDoc(
        doc(db, 'dating_profiles', user.uid),
        { certifiedMaster: false, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      notify(`Certification refusée/révoquée pour ${user.displayName}.`);
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de refuser/révoquer cette certification.'));
    }
  };

  // Actions Bannissement
  const executePermanentBan = async (params: {
    uid: string;
    email?: string;
    phoneNumber?: string;
    reason: string;
  }) => {
    const { uid, reason } = params;
    const now = new Date().toISOString();
    let targetEmail = params.email || '';
    let targetPhone = params.phoneNumber || '';

    try {
      const userSnap = await getDoc(doc(db, 'users', uid));
      if (userSnap.exists()) {
        const userData = userSnap.data() as UserPrivateProfile;
        if (!targetEmail && userData.email) targetEmail = userData.email;
        if (!targetPhone && userData.phoneNumber) {
          targetPhone = userData.phoneNumber;
        }
      }

      const hashes: string[] = [];

      if (targetEmail.trim()) {
        const emailHash = await hashEmailIdentifier(targetEmail);
        hashes.push(emailHash);
        await setDoc(doc(db, 'banned_identifiers', emailHash), {
          hash: emailHash,
          type: 'email',
          uid,
          createdAt: now,
        });
      }

      if (targetPhone.trim() && normalizePhoneForBan(targetPhone)) {
        const phoneHash = await hashPhoneIdentifier(targetPhone);
        hashes.push(phoneHash);
        await setDoc(doc(db, 'banned_identifiers', phoneHash), {
          hash: phoneHash,
          type: 'phone',
          uid,
          createdAt: now,
        });
      }

      await setDoc(doc(db, 'banned_users', uid), {
        uid,
        reason: reason.slice(0, 500),
        bannedBy: firebaseUser.email || ADMIN_EMAIL,
        identifierHashes: hashes,
        createdAt: now,
      });

      await deleteDoc(doc(db, 'dating_profiles', uid));
      await setDoc(
        doc(db, 'users', uid),
        { isBanned: true, isPaused: true, updatedAt: now },
        { merge: true }
      );

      notify(
        `Compte ${uid} banni définitivement (${hashes.length} empreinte(s) SHA-256).`
      );
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `banned_users/${uid}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible d’exécuter ce bannissement.'));
    }
  };

  const handleBanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banUid.trim() || !banReason.trim()) return;
    await executePermanentBan({
      uid: banUid.trim(),
      email: banEmail.trim(),
      phoneNumber: banPhone.trim(),
      reason: banReason.trim(),
    });
    setBanUid('');
    setBanEmail('');
    setBanPhone('');
    setBanReason('');
  };

  const handleLiftBan = async (ban: BannedUser) => {
    try {
      for (const hash of ban.identifierHashes || []) {
        await deleteDoc(doc(db, 'banned_identifiers', hash));
      }
      await deleteDoc(doc(db, 'banned_users', ban.uid));
      await setDoc(
        doc(db, 'users', ban.uid),
        { isBanned: false, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      notify(`Bannissement levé pour ${ban.uid}.`);
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `banned_users/${ban.uid}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de lever ce bannissement.'));
    }
  };

  // Actions Tickets & Annonces
  const handleReplyTicket = async (
    ticket: SupportRequest,
    nextStatus: SupportRequest['status']
  ) => {
    const reply = (ticketReplies[ticket.id] ?? ticket.adminReply ?? '').trim();
    try {
      await updateDoc(doc(db, 'support_requests', ticket.id), {
        adminReply: reply.slice(0, 2000),
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      notify(`Ticket « ${ticket.subject} » mis à jour.`);
    } catch (err) {
      logFirestoreError(
        err,
        OperationType.UPDATE,
        `support_requests/${ticket.id}`
      );
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de mettre à jour ce ticket.'));
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) return;
    try {
      await addDoc(collection(db, 'admin_announcements'), {
        title: annTitle.trim().slice(0, 140),
        message: annMessage.trim().slice(0, 1200),
        priority: annPriority,
        active: true,
        authorEmail: firebaseUser.email || ADMIN_EMAIL,
        createdAt: new Date().toISOString(),
      });
      setAnnTitle('');
      setAnnMessage('');
      notify('Annonce officielle publiée pour tous les membres DogDate.');
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'admin_announcements');
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de publier cette annonce.'));
    }
  };

  const handleGenerateAiDraft = async (
    kind: 'support' | 'private_message' | 'announcement',
    key: string,
    context: Record<string, unknown>,
    onSuccess: (res: { title?: string; draft: string }) => void
  ) => {
    setAiDraftLoadingKey(key);
    setErrorMsg(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch('/api/supervisor/ai-draft', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ kind, context }),
      });

      const payload = (await res.json()) as {
        title?: string;
        draft?: string;
        error?: string;
      };

      if (!res.ok || !payload.draft) {
        throw new Error(payload.error || 'Impossible de générer une proposition IA.');
      }

      onSuccess({ title: payload.title, draft: payload.draft });
      notify('Proposition IA prête — relisez et ajustez avant envoi.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la génération de la proposition IA.'
      );
    } finally {
      setAiDraftLoadingKey(null);
    }
  };

  const handleSendPrivateMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = pmText.trim();
    if (!pmTargetUid || !cleanText) return;

    setPmSending(true);
    setErrorMsg(null);
    try {
      const targetUser = usersByUid[pmTargetUid];
      const sortedIds = [firebaseUser.uid, pmTargetUid].sort();
      const convId = `${sortedIds[0]}_${sortedIds[1]}`;
      const now = new Date().toISOString();

      await addDoc(collection(db, 'conversations', convId, 'messages'), {
        senderId: firebaseUser.uid,
        senderName: 'Équipe DogDate (Superviseur)',
        text: cleanText.slice(0, 2000),
        createdAt: now,
      });

      await setDoc(
        doc(db, 'conversations', convId),
        {
          participants: sortedIds,
          participantNames: {
            [firebaseUser.uid]: 'Équipe DogDate (Superviseur)',
            [pmTargetUid]: targetUser?.displayName || 'Membre DogDate',
          },
          lastMessage: cleanText.slice(0, 200),
          lastSenderId: firebaseUser.uid,
          updatedAt: now,
          createdAt: now,
        },
        { merge: true }
      );

      setPmText('');
      setPmContextReason('');
      notify(
        `Message privé envoyé à ${targetUser?.displayName || pmTargetUid}.`
      );
    } catch (err) {
      logFirestoreError(err, OperationType.CREATE, 'conversations');
      setErrorMsg(
        formatFirestoreErrorMessage(err, 'Impossible d’envoyer ce message privé.')
      );
    } finally {
      setPmSending(false);
    }
  };

  const handleToggleAnnouncement = async (ann: AdminAnnouncement) => {
    try {
      await updateDoc(doc(db, 'admin_announcements', ann.id), {
        active: !ann.active,
      });
      notify(ann.active ? 'Annonce masquée.' : 'Annonce réactivée.');
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `admin_announcements/${ann.id}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de modifier cette annonce.'));
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'admin_announcements', id));
      notify('Annonce supprimée.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `admin_announcements/${id}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de supprimer cette annonce.'));
    }
  };

  const handleUpdateLostAlert = async (
    id: string,
    status: LostDogAlert['status']
  ) => {
    try {
      await updateDoc(doc(db, 'lost_dog_alerts', id), { status });
      notify(`Alerte SOS mise à jour (${status}).`);
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `lost_dog_alerts/${id}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de mettre à jour cette alerte SOS.'));
    }
  };

  const handleDeleteLostAlert = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'lost_dog_alerts', id));
      notify('Alerte SOS supprimée.');
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `lost_dog_alerts/${id}`);
      setErrorMsg(formatFirestoreErrorMessage(err, 'Impossible de supprimer cette alerte SOS.'));
    }
  };

  // Listes filtrées
  const pendingReports = useMemo(
    () => reports.filter((r) => r.status === 'pending'),
    [reports]
  );
  const activeSurveillances = useMemo(
    () => surveillances.filter((s) => s.status !== 'completed'),
    [surveillances]
  );
  const pendingCerts = useMemo(
    () => usersList.filter((u) => u.certificationStatus === 'pending'),
    [usersList]
  );
  const openTickets = useMemo(
    () => tickets.filter((t) => t.status !== 'resolved'),
    [tickets]
  );
  const activeSos = useMemo(
    () => lostAlerts.filter((a) => a.status === 'active'),
    [lostAlerts]
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      if (memberFilter === 'active' && (u.isPaused || u.isBanned)) return false;
      if (memberFilter === 'paused' && !u.isPaused) return false;
      if (memberFilter === 'certified' && !u.certifiedMaster) return false;
      if (memberFilter === 'banned' && !u.isBanned) return false;
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.sector || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [usersList, memberSearch, memberFilter]);

  const filteredReports = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return reports.filter((r) => {
      if (reportFilter !== 'all' && r.status !== reportFilter) return false;
      if (!q) return true;
      return (
        (r.reportedName || '').toLowerCase().includes(q) ||
        (r.reporterName || '').toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q) ||
        (r.reportedUid || '').toLowerCase().includes(q)
      );
    });
  }, [reports, reportFilter, reportSearch]);

  const filteredCerts = useMemo(() => {
    return usersList.filter((u) => {
      if (certFilter === 'all') {
        return u.certificationStatus && u.certificationStatus !== 'none';
      }
      return u.certificationStatus === certFilter;
    });
  }, [usersList, certFilter]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) =>
      ticketFilter === 'all' ? true : t.status === ticketFilter
    );
  }, [tickets, ticketFilter]);

  const filteredBans = useMemo(() => {
    const q = banSearch.trim().toLowerCase();
    if (!q) return bannedUsers;
    return bannedUsers.filter(
      (b) =>
        b.uid.toLowerCase().includes(q) ||
        (b.reason || '').toLowerCase().includes(q)
    );
  }, [bannedUsers, banSearch]);

  if (!isAuthorized) {
    return (
      <div className="bg-white border border-zinc-200 rounded-3xl p-8 text-center max-w-lg mx-auto">
        <h2 className="font-display text-xl font-bold text-zinc-900 mb-2">
          Accès restreint
        </h2>
        <p className="text-sm text-zinc-600">
          La console superviseur est réservée au compte administrateur vérifié.
        </p>
      </div>
    );
  }

  const selectedSurv =
    surveillances.find((s) => s.userId === selectedSurvId) || null;

  const navTabs: {
    id: SupervisorTab;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'overview',
      label: 'Vue d’ensemble',
      icon: <LayoutDashboard className="w-3.5 h-3.5" />,
    },
    {
      id: 'members',
      label: 'Membres',
      count: usersList.length,
      icon: <Users className="w-3.5 h-3.5" />,
    },
    {
      id: 'reports',
      label: 'Signalements',
      count: pendingReports.length,
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
    {
      id: 'surveillance',
      label: 'Surveillance 14j & IA',
      count: activeSurveillances.length,
      icon: <Eye className="w-3.5 h-3.5" />,
    },
    {
      id: 'certifications',
      label: 'Certifications',
      count: pendingCerts.length,
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
    },
    {
      id: 'bans',
      label: 'Bannissements',
      count: bannedUsers.length,
      icon: <Ban className="w-3.5 h-3.5" />,
    },
    {
      id: 'operations',
      label: 'Tickets, SOS & Annonces',
      count: openTickets.length + activeSos.length,
      icon: <Megaphone className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="space-y-6 supervisor-surface">
      {/* Bannière d'en-tête harmonisée avec l'application DogDate */}
      <div className="bg-white border border-zinc-200/90 rounded-3xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <BrandMark size="lg" />
            <div>
              <p className="text-xs font-semibold text-[#00897B] mb-1">
                Rennes Métropole · Administration vérifiée ({firebaseUser.email})
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900">
                Espace Superviseur DogDate
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('surveillance')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              Audit IA & Surveillance
            </button>
            <button
              type="button"
              onClick={() => setTab('operations')}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="w-4 h-4 text-[#00897B]" />
              Publier une annonce
            </button>
            <button
              type="button"
              onClick={openPicker}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4 text-[#FF5A5F]" />
              Choisir le logo
            </button>
          </div>
        </div>

        {/* Navigation segmentée alignée sur le design DogDate */}
        <div className="flex items-center gap-1.5 p-1 bg-zinc-100 rounded-2xl overflow-x-auto">
          {navTabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? item.id === 'bans'
                      ? 'bg-white text-[#C9383D] shadow-sm'
                      : 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`font-mono tabular-nums ${
                      active ? 'text-[#FF5A5F]' : 'text-zinc-400'
                    }`}
                  >
                    ({item.count})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className="p-4 rounded-2xl bg-[#00897B]/10 border border-[#00897B]/30 text-xs sm:text-sm font-semibold text-[#00695C]">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 text-xs sm:text-sm font-semibold text-[#C9383D]">
          {errorMsg}
        </div>
      )}

      {/* 1. VUE D'ENSEMBLE */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <button
              type="button"
              onClick={() => setTab('reports')}
              className="bg-white border border-zinc-200 hover:border-[#FF5A5F]/50 rounded-2xl p-4 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs text-zinc-500 mb-1">Signalements</p>
              <p className="font-display text-2xl font-bold text-[#FF5A5F] tabular-nums">
                {pendingReports.length}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">à traiter</p>
            </button>

            <button
              type="button"
              onClick={() => setTab('surveillance')}
              className="bg-white border border-zinc-200 hover:border-zinc-300 rounded-2xl p-4 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs text-zinc-500 mb-1">Surveillance 14j</p>
              <p className="font-display text-2xl font-bold text-zinc-900 tabular-nums">
                {activeSurveillances.length}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">dossiers actifs</p>
            </button>

            <button
              type="button"
              onClick={() => setTab('certifications')}
              className="bg-white border border-zinc-200 hover:border-[#00897B]/50 rounded-2xl p-4 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs text-zinc-500 mb-1">Certifications</p>
              <p className="font-display text-2xl font-bold text-[#00897B] tabular-nums">
                {pendingCerts.length}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">en attente</p>
            </button>

            <button
              type="button"
              onClick={() => setTab('operations')}
              className="bg-white border border-zinc-200 hover:border-zinc-300 rounded-2xl p-4 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs text-zinc-500 mb-1">Tickets Support</p>
              <p className="font-display text-2xl font-bold text-zinc-900 tabular-nums">
                {openTickets.length}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">ouverts</p>
            </button>

            <button
              type="button"
              onClick={() => setTab('operations')}
              className="bg-white border border-zinc-200 hover:border-[#FF5A5F]/50 rounded-2xl p-4 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs text-zinc-500 mb-1">Alertes SOS</p>
              <p className="font-display text-2xl font-bold text-[#C9383D] tabular-nums">
                {activeSos.length}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">chiens perdus</p>
            </button>

            <button
              type="button"
              onClick={() => setTab('members')}
              className="bg-white border border-zinc-200 hover:border-zinc-300 rounded-2xl p-4 text-left transition-colors cursor-pointer"
            >
              <p className="text-xs text-zinc-500 mb-1">Communauté</p>
              <p className="font-display text-2xl font-bold text-zinc-900 tabular-nums">
                {usersList.length}
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {bannedUsers.length} banni(s)
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Actions prioritaires */}
            <section className="lg:col-span-7 bg-white border border-zinc-200 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-zinc-900">
                  File d’actions prioritaires
                </h2>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {pendingReports.length +
                    pendingCerts.length +
                    openTickets.length +
                    activeSos.length}{' '}
                  élément(s)
                </span>
              </div>

              {pendingReports.length === 0 &&
              pendingCerts.length === 0 &&
              openTickets.length === 0 &&
              activeSos.length === 0 ? (
                <div className="py-10 text-center text-sm text-zinc-500">
                  Tout est à jour sur Rennes Métropole. Aucune urgence en attente.
                </div>
              ) : (
                <div className="divide-y divide-zinc-100">
                  {pendingReports.slice(0, 3).map((rep) => {
                    const targetName =
                      rep.reportedName ||
                      usersByUid[rep.reportedUid]?.displayName ||
                      rep.reportedUid;
                    return (
                      <div
                        key={rep.id}
                        className="py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#FF5A5F]">
                            Signalement · {rep.contextType}
                          </p>
                          <p className="text-sm font-semibold text-zinc-900 truncate">
                            {targetName} — {rep.reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReportFilter('pending');
                            setTab('reports');
                          }}
                          className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          Traiter
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  {pendingCerts.slice(0, 3).map((u) => (
                    <div
                      key={u.uid}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#00897B]">
                          Certification Maître en attente
                        </p>
                        <p className="text-sm font-semibold text-zinc-900 truncate">
                          {u.displayName || 'Sans nom'} · {u.sector || 'Rennes'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCertFilter('pending');
                          setTab('certifications');
                        }}
                        className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        Vérifier
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {openTickets.slice(0, 3).map((t) => {
                    const ticketAuthor =
                      t.userName || usersByUid[t.uid]?.displayName || t.uid;
                    return (
                      <div
                        key={t.id}
                        className="py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-600">
                            Ticket support · {t.category}
                          </p>
                          <p className="text-sm font-semibold text-zinc-900 truncate">
                            {t.subject} ({ticketAuthor})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setTicketFilter('open');
                            setTab('operations');
                          }}
                          className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          Répondre
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Raccourcis dossiers surveillance 14j */}
            <section className="lg:col-span-5 bg-white border border-zinc-200 rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-bold text-zinc-900">
                  Surveillance 14 jours
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('surveillance')}
                  className="text-xs font-semibold text-[#FF5A5F] hover:underline cursor-pointer"
                >
                  Tout voir
                </button>
              </div>

              {activeSurveillances.length === 0 ? (
                <p className="text-sm text-zinc-500 py-6 text-center">
                  Aucun profil sous surveillance active.
                </p>
              ) : (
                <div className="space-y-3">
                  {activeSurveillances.slice(0, 4).map((surv) => {
                    const startMs = toMillis(surv.startDate) || Date.now();
                    const daysElapsed = Math.min(
                      14,
                      Math.max(
                        1,
                        Math.ceil(
                          (Date.now() - startMs) / (1000 * 60 * 60 * 24)
                        )
                      )
                    );
                    const survDisplayName =
                      surv.displayName ||
                      usersByUid[surv.userId]?.displayName ||
                      surv.userId;
                    return (
                      <button
                        key={surv.userId}
                        type="button"
                        onClick={() => {
                          setSelectedSurvId(surv.userId);
                          setTab('surveillance');
                        }}
                        className="w-full text-left p-3.5 rounded-2xl border border-zinc-200 hover:border-zinc-300 transition-colors cursor-pointer space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-zinc-900 truncate">
                            {survDisplayName}
                          </span>
                          <span className="text-xs font-mono text-[#00897B] tabular-nums">
                            Jour {daysElapsed}/14
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#FF5A5F] rounded-full"
                            style={{ width: `${(daysElapsed / 14) * 100}%` }}
                          />
                        </div>
                        <p className="text-xs text-zinc-500 truncate">
                          {surv.reason}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* 2. ANNUAIRE MEMBRES */}
      {tab === 'members' && (
        <div className="space-y-4">
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Rechercher par nom, e-mail, secteur ou UID…"
                className="w-full min-h-[40px] pl-10 pr-4 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-[#FF5A5F]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-xl">
              {(
                [
                  ['all', 'Tous'],
                  ['active', 'Actifs'],
                  ['paused', 'En pause'],
                  ['certified', 'Certifiés'],
                  ['banned', 'Bannis'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMemberFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    memberFilter === key
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center text-sm text-zinc-500">
              Aucun membre ne correspond à cette recherche.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredMembers.map((u) => {
                const publicCard = datingProfilesMap[u.uid];
                const dogSummary = (u.dogs || [])
                  .map((d) => (d.breed ? `${d.name} (${d.breed})` : d.name))
                  .filter(Boolean)
                  .join(', ');
                return (
                  <article
                    key={u.uid}
                    className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      {u.photoUrl ? (
                        <img
                          src={u.photoUrl}
                          alt={u.displayName || 'Membre'}
                          className="w-12 h-12 rounded-2xl object-cover border border-zinc-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-[#FF5A5F]/10 text-[#FF5A5F] font-display font-bold flex items-center justify-center shrink-0">
                          {(u.displayName || 'D').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                          <span>
                            {u.sector || 'Rennes'} ·{' '}
                            {u.isBanned
                              ? 'Banni'
                              : u.isPaused
                                ? 'En pause'
                                : publicCard
                                  ? 'Visible en découverte'
                                  : 'Profil privé'}
                          </span>
                          {u.certifiedMaster && (
                            <span className="text-[#00897B] font-semibold inline-flex items-center gap-1">
                              <ShieldCheck className="w-3.5 h-3.5" />
                              Certifié
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-lg font-bold text-zinc-900 truncate">
                          {u.displayName || 'Sans nom'}
                          {u.age ? `, ${u.age} ans` : ''}
                        </h3>
                        <p className="text-xs text-zinc-600 truncate">
                          {u.email || 'E-mail non renseigné'}
                          {u.phoneNumber ? ` · ${u.phoneNumber}` : ''}
                        </p>
                        {dogSummary && (
                          <p className="text-xs text-[#00897B] font-medium truncate">
                            {dogSummary}
                          </p>
                        )}
                        <p className="text-[11px] font-mono text-zinc-400 truncate">
                          UID : {u.uid} · {(u.dogs || []).length} chien(s)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-100">
                      <button
                        type="button"
                        onClick={() => setInspectedMember(u)}
                        className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer"
                      >
                        Voir fiche
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPmTargetUid(u.uid);
                          setTab('operations');
                        }}
                        className="px-3 py-1.5 rounded-xl border border-[#00897B]/30 bg-[#00897B]/5 hover:bg-[#00897B]/15 text-xs font-semibold text-[#00695C] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Message privé
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void startSurveillanceFor(
                            u.uid,
                            u.displayName || u.uid,
                            'Surveillance préventive ouverte depuis l’annuaire'
                          )
                        }
                        className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer whitespace-nowrap"
                      >
                        Surveillance 14j
                      </button>

                      {!u.certifiedMaster ? (
                        <button
                          type="button"
                          onClick={() => void handleApproveCert(u)}
                          className="px-3 py-1.5 rounded-xl bg-[#00897B]/10 hover:bg-[#00897B]/20 text-[#00695C] text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Certifier Maître
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleRejectCert(u)}
                          className="px-3 py-1.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer whitespace-nowrap"
                        >
                          Retirer certif.
                        </button>
                      )}

                      {!u.isBanned && (
                        <button
                          type="button"
                          onClick={() => {
                            setBanUid(u.uid);
                            setBanEmail(u.email || '');
                            setBanPhone(u.phoneNumber || '');
                            setTab('bans');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#FF5A5F]/10 hover:bg-[#FF5A5F]/20 text-[#C9383D] text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Bannir…
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. SIGNALEMENTS */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Filtrer par nom, motif ou UID…"
                className="w-full min-h-[40px] pl-10 pr-4 py-2 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:border-[#FF5A5F]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-xl">
              {(
                [
                  ['pending', 'En attente'],
                  ['resolved', 'Résolus'],
                  ['dismissed', 'Classés'],
                  ['all', 'Tous'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setReportFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    reportFilter === key
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredReports.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center text-sm text-zinc-500">
              Aucun signalement dans cette catégorie.
            </div>
          ) : (
            filteredReports.map((rep) => {
              const targetName =
                rep.reportedName ||
                usersByUid[rep.reportedUid]?.displayName ||
                rep.reportedUid;
              const authorName =
                rep.reporterName ||
                usersByUid[rep.reporterUid]?.displayName ||
                rep.reporterUid ||
                'Membre';
              return (
                <div
                  key={rep.id}
                  className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span
                        className={`font-semibold ${
                          rep.status === 'pending' ? 'text-[#FF5A5F]' : 'text-[#00897B]'
                        }`}
                      >
                        {rep.status === 'pending'
                          ? 'En attente'
                          : rep.status === 'resolved'
                            ? 'Résolu'
                            : 'Classé'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{rep.contextType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Cible : {rep.reportedUid}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-zinc-900">
                      {targetName} — {rep.reason}
                    </h3>
                    <p className="text-sm text-zinc-600">{rep.details}</p>
                    <p className="text-xs text-zinc-400">
                      Signalé par {authorName} · {formatDateFr(rep.createdAt, 'datetime')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void startSurveillanceFor(
                          rep.reportedUid,
                          targetName,
                          `Suite au signalement : ${rep.reason}`
                        )
                      }
                      className="px-3 py-2 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer whitespace-nowrap"
                    >
                      Surveillance 14j
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUpdateReportStatus(rep.id, 'resolved')}
                      className="px-3 py-2 rounded-xl bg-[#00897B] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Résoudre
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUpdateReportStatus(rep.id, 'dismissed')}
                      className="px-3 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer whitespace-nowrap"
                    >
                      Classer
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void executePermanentBan({
                          uid: rep.reportedUid,
                          reason: `Bannissement suite au signalement : ${rep.reason}`,
                        })
                      }
                      className="px-3 py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Bannir
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 4. SURVEILLANCE 14 JOURS + AUDIT IA GEMINI */}
      {tab === 'surveillance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={handleCreateSurveillance}
              className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3"
            >
              <h2 className="font-display text-lg font-bold text-zinc-900">
                Ouvrir une surveillance 14 jours
              </h2>
              {usersList.length > 0 && (
                <select
                  value={survUserId}
                  onChange={(e) => {
                    const uid = e.target.value;
                    setSurvUserId(uid);
                    const found = usersList.find((u) => u.uid === uid);
                    if (found) setSurvName(found.displayName || '');
                  }}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs bg-white"
                >
                  <option value="">Sélectionner un membre…</option>
                  {usersList.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.email || u.uid})
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                value={survUserId}
                onChange={(e) => setSurvUserId(e.target.value)}
                placeholder="Ou saisir l’UID Firebase"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs font-mono"
              />
              <input
                type="text"
                value={survName}
                onChange={(e) => setSurvName(e.target.value)}
                placeholder="Nom affiché"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs"
              />
              <textarea
                rows={2}
                required
                value={survReason}
                onChange={(e) => setSurvReason(e.target.value)}
                placeholder="Motif de mise sous surveillance…"
                className="w-full p-3 rounded-xl border border-zinc-200 text-xs"
              />
              <button
                type="submit"
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
              >
                Activer la fenêtre 14 jours
              </button>
            </form>

            <div className="bg-white border border-zinc-200 rounded-2xl divide-y divide-zinc-100">
              <div className="p-4">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Dossiers ({surveillances.length})
                </h3>
              </div>
              {surveillances.length === 0 ? (
                <p className="p-6 text-xs text-zinc-500 text-center">
                  Aucun profil sous surveillance.
                </p>
              ) : (
                surveillances.map((surv) => {
                  const endMs = toMillis(surv.endDate) || Date.now();
                  const daysLeft = Math.max(
                    0,
                    Math.ceil((endMs - Date.now()) / (1000 * 60 * 60 * 24))
                  );
                  const daysElapsed = Math.min(14, Math.max(1, 14 - daysLeft));
                  const survNameLabel =
                    surv.displayName ||
                    usersByUid[surv.userId]?.displayName ||
                    surv.userId;
                  return (
                    <button
                      key={surv.userId}
                      type="button"
                      onClick={() => setSelectedSurvId(surv.userId)}
                      className={`w-full text-left p-4 transition-colors cursor-pointer space-y-2 ${
                        selectedSurvId === surv.userId
                          ? 'bg-[#FF5A5F]/10'
                          : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-zinc-900 truncate">
                          {survNameLabel}
                        </span>
                        <span className="text-xs font-mono text-[#00897B] tabular-nums shrink-0">
                          {surv.status} · J-{daysLeft}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00897B] rounded-full"
                          style={{ width: `${(daysElapsed / 14) * 100}%` }}
                        />
                      </div>
                      <p className="text-xs text-zinc-600 line-clamp-2">
                        {surv.reason}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            {selectedSurv ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-zinc-100 pb-4">
                  <div className="space-y-1">
                    <p className="text-xs font-mono text-zinc-500">
                      UID : {selectedSurv.userId} · Statut : {selectedSurv.status}
                    </p>
                    <h2 className="font-display text-xl font-bold text-zinc-900">
                      {selectedSurv.displayName ||
                        usersByUid[selectedSurv.userId]?.displayName ||
                        selectedSurv.userId}
                    </h2>
                    <p className="text-xs text-zinc-600">{selectedSurv.reason}</p>
                  </div>

                  <button
                    type="button"
                    disabled={auditLoading}
                    onClick={() => void handleRunGeminiAudit(selectedSurv)}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-4 h-4" />
                    {auditLoading
                      ? 'Audit IA en cours…'
                      : 'Lancer l’audit IA complet (Gemini)'}
                  </button>
                </div>

                {/* Contrôles du dossier 14j */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateSurveillanceStatus(selectedSurv, 'active', 14)
                    }
                    className="px-3 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Prolonger +14j
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateSurveillanceStatus(selectedSurv, 'escalated')
                    }
                    className="px-3 py-1.5 rounded-xl border border-[#FF5A5F]/40 text-xs font-semibold text-[#C9383D] cursor-pointer"
                  >
                    Escalader
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleUpdateSurveillanceStatus(selectedSurv, 'completed')
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#00897B]/10 text-[#00695C] text-xs font-semibold cursor-pointer"
                  >
                    Clôturer
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void executePermanentBan({
                        uid: selectedSurv.userId,
                        reason: `Bannissement après surveillance 14j : ${selectedSurv.reason}`,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-[#FF5A5F] text-white text-xs font-semibold cursor-pointer"
                  >
                    Bannir définitivement
                  </button>
                </div>

                {/* Résultat Audit Gemini */}
                {selectedSurv.lastAiAudit && (
                  <div className="p-5 rounded-2xl bg-[#FAF9F7] border border-zinc-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#00897B]">
                        Audit IA Gemini ({selectedSurv.lastAiAudit.model})
                      </span>
                      <span className="text-xs font-mono tabular-nums text-zinc-700">
                        Risque :{' '}
                        <strong>{selectedSurv.lastAiAudit.niveauRisque}</strong> ·
                        Confiance {selectedSurv.lastAiAudit.scoreConfiance}/100
                      </span>
                    </div>
                    <p className="text-sm text-zinc-800 leading-relaxed">
                      {selectedSurv.lastAiAudit.resumeExecutif}
                    </p>
                    {(selectedSurv.lastAiAudit.signauxComportementaux || []).length >
                      0 && (
                      <div className="text-xs text-zinc-700 space-y-1">
                        <p className="font-semibold text-zinc-900">
                          Signaux comportementaux :
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {selectedSurv.lastAiAudit.signauxComportementaux.map(
                            (sig, idx) => (
                              <li key={idx}>{sig}</li>
                            )
                          )}
                        </ul>
                      </div>
                    )}
                    {(selectedSurv.lastAiAudit.mesuresPreventives || []).length >
                      0 && (
                      <div className="text-xs text-zinc-700 space-y-1">
                        <p className="font-semibold text-zinc-900">
                          Mesures préventives recommandées :
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5">
                          {selectedSurv.lastAiAudit.mesuresPreventives.map(
                            (mes, idx) => (
                              <li key={idx}>{mes}</li>
                            )
                          )}
                        </ul>
                      </div>
                    )}
                    <p className="text-xs font-semibold text-zinc-900 pt-1">
                      Décision conseillée :{' '}
                      {selectedSurv.lastAiAudit.recommandationAction}
                    </p>
                  </div>
                )}

                {/* Journal activity_logs */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Journal d’activité ({activityLogs.length})
                  </h3>

                  <form
                    onSubmit={handleAddActivityLog}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
                  >
                    <input
                      type="text"
                      required
                      value={logAction}
                      onChange={(e) => setLogAction(e.target.value)}
                      placeholder="Événement observé"
                      className="sm:col-span-4 min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 text-xs"
                    />
                    <input
                      type="text"
                      value={logDetails}
                      onChange={(e) => setLogDetails(e.target.value)}
                      placeholder="Détails factuels…"
                      className="sm:col-span-5 min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 text-xs"
                    />
                    <select
                      value={logSeverity}
                      onChange={(e) =>
                        setLogSeverity(e.target.value as 'low' | 'medium' | 'high')
                      }
                      className="sm:col-span-3 min-h-[38px] px-2.5 py-1.5 rounded-xl border border-zinc-200 text-xs bg-white"
                    >
                      <option value="low">Gravité faible</option>
                      <option value="medium">Gravité moyenne</option>
                      <option value="high">Gravité élevée</option>
                    </select>
                    <button
                      type="submit"
                      className="sm:col-span-12 min-h-[38px] px-4 py-1.5 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-800 cursor-pointer"
                    >
                      Ajouter au journal 14 jours
                    </button>
                  </form>

                  <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl">
                    {activityLogs.length === 0 ? (
                      <p className="p-5 text-xs text-zinc-500 text-center">
                        Aucune entrée enregistrée dans le journal.
                      </p>
                    ) : (
                      activityLogs.map((log) => (
                        <div key={log.id} className="p-3.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-zinc-900">
                              {log.action}
                            </span>
                            <span className="font-mono text-zinc-400 tabular-nums">
                              {log.severity} · {formatDateFr(log.createdAt, 'datetime')}
                            </span>
                          </div>
                          {log.details && (
                            <p className="text-zinc-600">{log.details}</p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-zinc-200 rounded-2xl p-10 text-center text-sm text-zinc-500">
                Sélectionnez un dossier de surveillance à gauche pour consulter le
                journal d’activité et lancer un audit IA Gemini complet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. VALIDATION CERTIFICATIONS MAÎTRE */}
      {tab === 'certifications' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-xl w-fit">
            {(
              [
                ['pending', 'En attente'],
                ['approved', 'Validées'],
                ['rejected', 'Refusées'],
                ['all', 'Toutes'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCertFilter(key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  certFilter === key
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredCerts.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center text-sm text-zinc-500">
              Aucune demande de certification dans cette vue.
            </div>
          ) : (
            filteredCerts.map((u) => (
              <div
                key={u.uid}
                className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                    <span className="font-semibold text-[#00897B]">
                      {u.certificationStatus === 'approved'
                        ? 'Validée'
                        : u.certificationStatus === 'rejected'
                          ? 'Refusée'
                          : 'En attente'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{u.sector || 'Rennes'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{u.uid}</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-zinc-900">
                    {u.displayName} ({u.email})
                  </h3>
                  <p className="text-xs text-zinc-700">
                    <strong>Justificatif privé :</strong>{' '}
                    {u.certificationProofRef || 'Non renseigné'}
                  </p>
                  {u.certificationNote && (
                    <p className="text-xs text-zinc-600">
                      Note : {u.certificationNote}
                    </p>
                  )}
                  {u.certificationRejectionReason && (
                    <p className="text-xs text-[#C9383D]">
                      Motif de refus : {u.certificationRejectionReason}
                    </p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <input
                    type="text"
                    value={rejectReasons[u.uid] || ''}
                    onChange={(e) =>
                      setRejectReasons((prev) => ({
                        ...prev,
                        [u.uid]: e.target.value,
                      }))
                    }
                    placeholder="Motif si refus / révocation…"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 text-xs"
                  />
                  {!u.certifiedMaster && (
                    <button
                      type="button"
                      onClick={() => void handleApproveCert(u)}
                      className="min-h-[38px] px-4 py-2 rounded-xl bg-[#00897B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Valider
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRejectCert(u)}
                    className="min-h-[38px] px-4 py-2 rounded-xl border border-zinc-200 hover:border-[#FF5A5F] text-xs font-semibold text-zinc-700 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    {u.certifiedMaster ? 'Révoquer' : 'Refuser'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 6. BANNISSEMENTS DÉFINITIFS */}
      {tab === 'bans' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleBanSubmit}
            className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-[#C9383D]">
              Bannissement définitif (UID + SHA-256)
            </h2>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Bloque le compte dans <code>banned_users</code>, enregistre les
              empreintes SHA-256 e-mail/téléphone dans{' '}
              <code>banned_identifiers</code> et supprime le profil public.
            </p>
            {usersList.length > 0 && (
              <select
                value={banUid}
                onChange={(e) => {
                  const uid = e.target.value;
                  setBanUid(uid);
                  const found = usersList.find((u) => u.uid === uid);
                  if (found) {
                    setBanEmail(found.email || '');
                    setBanPhone(found.phoneNumber || '');
                  }
                }}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs bg-white"
              >
                <option value="">Sélectionner un membre…</option>
                {usersList
                  .filter((u) => !u.isBanned)
                  .map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName} ({u.email || u.uid})
                    </option>
                  ))}
              </select>
            )}
            <input
              type="text"
              required
              value={banUid}
              onChange={(e) => setBanUid(e.target.value)}
              placeholder="UID Firebase à bannir"
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs font-mono"
            />
            <input
              type="email"
              value={banEmail}
              onChange={(e) => setBanEmail(e.target.value)}
              placeholder="E-mail (auto-complété si connu)"
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs"
            />
            <input
              type="tel"
              value={banPhone}
              onChange={(e) => setBanPhone(e.target.value)}
              placeholder="Téléphone (auto-complété si connu)"
              className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs"
            />
            <textarea
              rows={2}
              required
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Motif officiel du bannissement…"
              className="w-full p-3 rounded-xl border border-zinc-200 text-xs"
            />
            <button
              type="submit"
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#FF5A5F] hover:bg-[#E8484D] text-white text-xs font-semibold cursor-pointer"
            >
              Exécuter le bannissement définitif
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={banSearch}
                onChange={(e) => setBanSearch(e.target.value)}
                placeholder="Rechercher un UID ou motif dans les bannissements…"
                className="w-full min-h-[40px] pl-10 pr-4 py-2 rounded-xl border border-zinc-200 bg-white text-xs"
              />
            </div>

            {filteredBans.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-8 text-center text-sm text-zinc-500">
                Aucun bannissement enregistré.
              </div>
            ) : (
              filteredBans.map((ban) => (
                <div
                  key={ban.uid}
                  className="bg-white border border-zinc-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <p className="text-xs font-mono text-zinc-500">
                      UID : {ban.uid} · {(ban.identifierHashes || []).length}{' '}
                      empreinte(s) SHA-256
                    </p>
                    <p className="text-sm font-semibold text-zinc-900">
                      {usersByUid[ban.uid]?.displayName
                        ? `${usersByUid[ban.uid].displayName} — `
                        : ''}
                      {ban.reason}
                    </p>
                    {(ban.identifierHashes || []).length > 0 && (
                      <p className="text-[11px] font-mono text-zinc-400">
                        Hashes :{' '}
                        {ban.identifierHashes!
                          .map((h) => `${h.slice(0, 12)}…`)
                          .join(' · ')}
                      </p>
                    )}
                    <p className="text-xs text-zinc-400">
                      Par {ban.bannedBy} le {formatDateFr(ban.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleLiftBan(ban)}
                    className="px-3.5 py-2 rounded-xl border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-700 cursor-pointer whitespace-nowrap"
                  >
                    Lever le bannissement
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* 7. TICKETS, SOS & ANNONCES OFFICIELLES */}
      {tab === 'operations' && (
        <div className="space-y-8">
          {/* Annonces officielles */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handlePublishAnnouncement}
              className="lg:col-span-5 bg-white border border-zinc-200 rounded-2xl p-5 space-y-3 h-fit"
            >
              <h2 className="font-display text-lg font-bold text-zinc-900">
                Publier une annonce officielle
              </h2>
              <p className="text-xs text-zinc-500">
                Diffusion visible dans le tableau de bord de tous les membres rennais.
              </p>
              <input
                type="text"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Titre de l’annonce"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs"
              />
              <select
                value={annPriority}
                onChange={(e) =>
                  setAnnPriority(e.target.value as 'info' | 'important' | 'urgent')
                }
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-zinc-200 text-xs bg-white"
              >
                <option value="info">Information</option>
                <option value="important">Important</option>
                <option value="urgent">Urgent</option>
              </select>
              <textarea
                rows={4}
                required
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Message visible par tous les membres DogDate…"
                className="w-full p-3 rounded-xl border border-zinc-200 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={aiDraftLoadingKey === 'announcement'}
                  onClick={() =>
                    void handleGenerateAiDraft(
                      'announcement',
                      'announcement',
                      {
                        objective:
                          annTitle.trim() ||
                          annMessage.trim() ||
                          'Vie locale, respect des parcs et rencontres bienveillantes à Rennes',
                        priority: annPriority,
                      },
                      (res) => {
                        if (res.title) setAnnTitle(res.title);
                        setAnnMessage(res.draft);
                      }
                    )
                  }
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-xl border border-[#00897B]/30 bg-[#00897B]/10 hover:bg-[#00897B]/15 text-[#00695C] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  {aiDraftLoadingKey === 'announcement'
                    ? 'Rédaction IA…'
                    : 'Proposer une annonce IA'}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold cursor-pointer"
                >
                  Diffuser l’annonce
                </button>
              </div>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <h3 className="font-display text-lg font-bold text-zinc-900">
                Annonces officielles ({announcements.length})
              </h3>
              {announcements.length === 0 ? (
                <div className="bg-white border border-zinc-200 rounded-2xl p-6 text-center text-sm text-zinc-500">
                  Aucune annonce publiée.
                </div>
              ) : (
                announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className="bg-white border border-zinc-200 rounded-2xl p-4 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <Megaphone className="w-4 h-4 text-[#00897B] mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs text-[#00897B] font-semibold">
                          {ann.priority} · {ann.active ? 'Visible dans l’app' : 'Masquée'}
                        </p>
                        <p className="text-sm font-bold text-zinc-900">
                          {ann.title}
                        </p>
                        <p className="text-xs text-zinc-600 mt-0.5">
                          {ann.message}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleAnnouncement(ann)}
                        className="px-3 py-1.5 rounded-xl border border-zinc-200 text-xs font-medium cursor-pointer"
                      >
                        {ann.active ? 'Masquer' : 'Activer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAnnouncement(ann.id)}
                        className="p-2 text-zinc-400 hover:text-[#FF5A5F] cursor-pointer"
                        aria-label="Supprimer l’annonce"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Envoi de message privé superviseur (avec aide à la rédaction IA) */}
          <section className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-900 inline-flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-[#00897B]" />
                  Envoyer un message privé à un membre
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Le message arrive directement dans la messagerie de l’utilisateur sélectionné (avec proposition de réponse IA).
                </p>
              </div>
            </div>

            <form onSubmit={handleSendPrivateMessage} className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-zinc-700">
                    Destinataire
                  </span>
                  <select
                    required
                    value={pmTargetUid}
                    onChange={(e) => setPmTargetUid(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-xs bg-white"
                  >
                    <option value="">Sélectionner un membre…</option>
                    {usersList
                      .filter((u) => u.uid !== firebaseUser.uid)
                      .map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName || 'Membre'} · {u.sector || 'Rennes'} (
                          {u.email || u.uid.slice(0, 6)})
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-zinc-700">
                    Contexte / motif pour l’assistant IA (optionnel)
                  </span>
                  <input
                    type="text"
                    value={pmContextReason}
                    onChange={(e) => setPmContextReason(e.target.value)}
                    placeholder="Ex. Bienvenue, rappel courtoisie parc, suivi signalement…"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-xs"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-zinc-700">
                  Contenu du message privé
                </span>
                <textarea
                  rows={3}
                  required
                  value={pmText}
                  onChange={(e) => setPmText(e.target.value)}
                  placeholder="Rédigez votre message ou cliquez sur « Proposer message IA »…"
                  className="w-full p-3 rounded-xl border border-zinc-200 text-xs"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!pmTargetUid || aiDraftLoadingKey === 'private_message'}
                  onClick={() => {
                    const target = usersByUid[pmTargetUid];
                    void handleGenerateAiDraft(
                      'private_message',
                      'private_message',
                      {
                        memberName: target?.displayName || 'Membre DogDate',
                        sector: target?.sector || 'Rennes',
                        reason:
                          pmContextReason.trim() ||
                          pmText.trim() ||
                          'Prise de contact cordiale et accompagnement sur DogDate',
                      },
                      (res) => setPmText(res.draft)
                    );
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#00897B]/30 bg-[#00897B]/10 hover:bg-[#00897B]/15 text-[#00695C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  {aiDraftLoadingKey === 'private_message'
                    ? 'Rédaction IA…'
                    : 'Proposer message IA'}
                </button>

                <button
                  type="submit"
                  disabled={!pmTargetUid || !pmText.trim() || pmSending}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#00897B] hover:bg-[#007569] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  {pmSending ? 'Envoi en cours…' : 'Envoyer le message privé'}
                </button>
              </div>
            </form>
          </section>

          {/* Tickets Support */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-zinc-900 inline-flex items-center gap-2">
                <LifeBuoy className="w-5 h-5 text-[#00897B]" />
                Tickets Support ({filteredTickets.length})
              </h2>
              <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-xl w-fit">
                {(
                  [
                    ['open', 'Ouverts'],
                    ['in_progress', 'En cours'],
                    ['resolved', 'Résolus'],
                    ['all', 'Tous'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTicketFilter(key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      ticketFilter === key
                        ? 'bg-white text-zinc-900 shadow-sm'
                        : 'text-zinc-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTickets.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-6 text-center text-sm text-zinc-500">
                Aucun ticket dans cette catégorie.
              </div>
            ) : (
              filteredTickets.map((t) => {
                const ticketUser =
                  t.userName || usersByUid[t.uid]?.displayName || 'Membre';
                return (
                  <div
                    key={t.id}
                    className="bg-white border border-zinc-200 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs text-zinc-500">
                          {t.category} · {ticketUser} ({t.uid}) ·{' '}
                          {formatDateFr(t.createdAt, 'datetime')}
                        </span>
                        <h3 className="text-base font-bold text-zinc-900">
                          {t.subject}
                        </h3>
                      </div>
                      <span className="text-xs font-semibold text-[#00897B]">
                        {t.status}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-700">{t.message}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Bonjour, votre demande est bien prise en charge par notre équipe.',
                        'C’est résolu de notre côté. Merci pour votre patience !',
                      ].map((preset, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() =>
                            setTicketReplies((prev) => ({ ...prev, [t.id]: preset }))
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-[11px] text-zinc-600 cursor-pointer text-left"
                        >
                          {preset}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={aiDraftLoadingKey === `ticket_${t.id}`}
                        onClick={() =>
                          void handleGenerateAiDraft(
                            'support',
                            `ticket_${t.id}`,
                            {
                              subject: t.subject,
                              category: t.category,
                              userName: ticketUser,
                              userMessage: t.message,
                            },
                            (res) =>
                              setTicketReplies((prev) => ({
                                ...prev,
                                [t.id]: res.draft,
                              }))
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-[#00897B]/30 bg-[#00897B]/10 hover:bg-[#00897B]/15 text-[11px] font-semibold text-[#00695C] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                      >
                        <Sparkles className="w-3 h-3 shrink-0" />
                        {aiDraftLoadingKey === `ticket_${t.id}`
                          ? 'Rédaction IA…'
                          : 'Proposer réponse IA'}
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <textarea
                        rows={2}
                        value={ticketReplies[t.id] ?? t.adminReply ?? ''}
                        onChange={(e) =>
                          setTicketReplies((prev) => ({
                            ...prev,
                            [t.id]: e.target.value,
                          }))
                        }
                        placeholder="Réponse officielle à l’utilisateur…"
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 text-xs"
                      />
                      <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleReplyTicket(t, 'in_progress')}
                          className="px-3.5 py-2 rounded-xl border border-zinc-200 text-xs font-semibold cursor-pointer"
                        >
                          En cours
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReplyTicket(t, 'resolved')}
                          className="px-3.5 py-2 rounded-xl bg-[#00897B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Répondre & résoudre
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </section>

          {/* Alertes SOS */}
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-zinc-900 inline-flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#FF5A5F]" />
              Modération des alertes SOS ({lostAlerts.length})
            </h2>
            {lostAlerts.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-2xl p-6 text-center text-sm text-zinc-500">
                Aucune alerte SOS enregistrée.
              </div>
            ) : (
              lostAlerts.map((a) => {
                const ownerLabel =
                  a.ownerName || usersByUid[a.ownerUid]?.displayName || 'Maître';
                return (
                  <div
                    key={a.id}
                    className="bg-white border border-zinc-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs text-zinc-500">
                        <span
                          className={`font-semibold ${
                            a.status === 'active'
                              ? 'text-[#C9383D]'
                              : 'text-[#00897B]'
                          }`}
                        >
                          {a.status === 'active'
                            ? 'Active'
                            : a.status === 'found'
                              ? 'Retrouvé'
                              : 'Clôturée'}
                        </span>{' '}
                        · {a.sector} · {a.lastSeenPlace} ·{' '}
                        {formatDateFr(a.createdAt, 'datetime')}
                      </p>
                      <p className="text-sm font-bold text-zinc-900">
                        {a.dogName} ({a.breed}) — {ownerLabel}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {a.status === 'active' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleUpdateLostAlert(a.id, 'found')}
                            className="px-3 py-1.5 rounded-xl bg-[#00897B] text-white text-xs font-semibold cursor-pointer"
                          >
                            Retrouvé
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateLostAlert(a.id, 'closed')}
                            className="px-3 py-1.5 rounded-xl border border-zinc-200 text-xs font-semibold cursor-pointer"
                          >
                            Clôturer
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteLostAlert(a.id)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#C9383D] hover:bg-[#FF5A5F]/10 cursor-pointer"
                      >
                        Supprimer
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* Modale Fiche complète d'un membre */}
      {inspectedMember && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-4">
              <div className="flex items-center gap-3 min-w-0">
                {inspectedMember.photoUrl ? (
                  <img
                    src={inspectedMember.photoUrl}
                    alt={inspectedMember.displayName || 'Membre'}
                    className="w-14 h-14 rounded-2xl object-cover border border-zinc-200 shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-[#FF5A5F]/10 text-[#FF5A5F] font-display text-lg font-bold flex items-center justify-center shrink-0">
                    {(inspectedMember.displayName || 'D').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-xl font-bold text-zinc-900 truncate">
                    {inspectedMember.displayName || 'Sans nom'}
                    {inspectedMember.age ? `, ${inspectedMember.age} ans` : ''}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {inspectedMember.sector || 'Rennes'} ·{' '}
                    {inspectedMember.certifiedMaster
                      ? 'Maître certifié'
                      : 'Non certifié'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedMember(null)}
                className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-500 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs text-zinc-700">
              <p>
                <strong>UID :</strong>{' '}
                <span className="font-mono">{inspectedMember.uid}</span>
              </p>
              <p>
                <strong>E-mail :</strong>{' '}
                {inspectedMember.email || 'Non renseigné'}
              </p>
              <p>
                <strong>Téléphone :</strong>{' '}
                {inspectedMember.phoneNumber || 'Non renseigné'}
              </p>
              <p>
                <strong>Bio :</strong>{' '}
                {inspectedMember.bio || 'Aucune bio renseignée.'}
              </p>
              {inspectedMember.certificationProofRef && (
                <p>
                  <strong>Justificatif certification :</strong>{' '}
                  {inspectedMember.certificationProofRef}
                </p>
              )}
              {inspectedMember.certificationNote && (
                <p>
                  <strong>Note certification :</strong>{' '}
                  {inspectedMember.certificationNote}
                </p>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-zinc-100">
              <p className="text-xs font-semibold text-zinc-900">
                Chiens déclarés ({(inspectedMember.dogs || []).length})
              </p>
              {(inspectedMember.dogs || []).length === 0 ? (
                <p className="text-xs text-zinc-500">Aucun chien enregistré.</p>
              ) : (
                <div className="space-y-2">
                  {(inspectedMember.dogs || []).map((dog, idx) => (
                    <div
                      key={`${dog.name}-${idx}`}
                      className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/70 text-xs space-y-0.5"
                    >
                      <p className="font-semibold text-zinc-900">
                        {dog.name} — {dog.breed}
                      </p>
                      <p className="text-zinc-600">
                        {dog.age} ans · Gabarit {dog.size} · Énergie {dog.energy}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
