import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'servicesp12345@gmail.com';
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');

interface FirebaseConfigFile {
  projectId: string;
}

function getFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseConfigFile;
    return parsed.projectId || 'speedy-crane-465909-q6';
  } catch {
    return 'speedy-crane-465909-q6';
  }
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache = { certs: {}, expiresAt: 0 };

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certCache.expiresAt && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }

  const response = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!response.ok) {
    throw new Error('Impossible de récupérer les certificats Firebase Auth.');
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await response.json()) as Record<string, string>;

  certCache = {
    certs,
    expiresAt: now + maxAgeSeconds * 1000,
  };
  return certs;
}

interface DecodedFirebaseToken {
  aud: string;
  iss: string;
  sub: string;
  exp: number;
  iat: number;
  email?: string;
  email_verified?: boolean;
}

async function verifyFirebaseBearerToken(token: string): Promise<DecodedFirebaseToken> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Jeton d’authentification invalide.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const headerJson = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as DecodedFirebaseToken;

  if (headerJson.alg !== 'RS256' || !headerJson.kid) {
    throw new Error('Algorithme de jeton non pris en charge.');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[headerJson.kid];
  if (!certPem) {
    throw new Error('Clé de signature du jeton introuvable.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureValid = verifier.verify(certPem, Buffer.from(signatureB64, 'base64url'));
  if (!signatureValid) {
    throw new Error('Signature du jeton invalide.');
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.aud !== projectId) {
    throw new Error('Audience Firebase invalide.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Émetteur Firebase invalide.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Identifiant utilisateur manquant dans le jeton.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Session expirée. Veuillez vous reconnecter.');
  }

  return payload;
}

interface AuditRequestBody {
  userId?: unknown;
  displayName?: unknown;
  surveillanceReason?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  activityLogs?: unknown;
  relatedReports?: unknown;
  profileSummary?: unknown;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'dogdate-rennes-web' });
  });

  app.post('/api/supervisor/gemini-audit', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Authentification requise.' });
        return;
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      const claims = await verifyFirebaseBearerToken(idToken);

      if (
        !claims.email ||
        claims.email.toLowerCase() !== ADMIN_EMAIL ||
        claims.email_verified !== true
      ) {
        res.status(403).json({
          error: 'Accès réservé au compte superviseur vérifié.',
        });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'Clé GEMINI_API_KEY absente sur le serveur.',
        });
        return;
      }

      const body = (req.body || {}) as AuditRequestBody;
      const userId = typeof body.userId === 'string' ? body.userId.slice(0, 128) : '';
      if (!userId) {
        res.status(400).json({ error: 'userId requis pour l’audit.' });
        return;
      }

      const displayName =
        typeof body.displayName === 'string' ? body.displayName.slice(0, 80) : 'Utilisateur';
      const surveillanceReason =
        typeof body.surveillanceReason === 'string' ? body.surveillanceReason.slice(0, 500) : '';
      const startDate = typeof body.startDate === 'string' ? body.startDate.slice(0, 40) : '';
      const endDate = typeof body.endDate === 'string' ? body.endDate.slice(0, 40) : '';
      const activityLogs = Array.isArray(body.activityLogs) ? body.activityLogs.slice(0, 50) : [];
      const relatedReports = Array.isArray(body.relatedReports) ? body.relatedReports.slice(0, 25) : [];
      const profileSummary =
        body.profileSummary && typeof body.profileSummary === 'object' ? body.profileSummary : {};

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const promptContext = JSON.stringify(
        {
          userId,
          displayName,
          surveillanceReason,
          fenetreSurveillance: { startDate, endDate },
          profileSummary,
          activityLogs,
          relatedReports,
        },
        null,
        2
      );

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyse ce dossier de surveillance sur 14 jours de la plateforme communautaire canine DogDate (Rennes Métropole) et produis un audit complet, factuel et mesuré en français :\n\n${promptContext}`,
        config: {
          systemInstruction:
            "Tu es l'analyste sécurité et modération de la communauté DogDate (Rennes Métropole). Évalue objectivement les risques comportementaux (harcèlement, fraude pet-sitting, mise en danger animale, faux profils, contournement de règles) à partir des journaux d'activité et signalements fournis. Rédige exclusivement en français clair et professionnel.",
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              niveauRisque: {
                type: Type.STRING,
                description: "Niveau de risque parmi : 'Faible', 'Modéré', 'Élevé', 'Critique'.",
              },
              scoreConfiance: {
                type: Type.INTEGER,
                description: 'Indice de confiance de 0 à 100 sur la sécurité du profil.',
              },
              resumeExecutif: {
                type: Type.STRING,
                description: 'Synthèse claire en 3 à 5 phrases pour le superviseur.',
              },
              signauxComportementaux: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Liste factuelle des signaux positifs ou préoccupants détectés.',
              },
              recommandationAction: {
                type: Type.STRING,
                description:
                  "Décision recommandée : 'Clôturer la surveillance', 'Prolonger la surveillance 14j', 'Avertissement officiel', ou 'Bannissement définitif'.",
              },
              mesuresPreventives: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Actions concrètes recommandées pour le superviseur.',
              },
            },
            required: [
              'niveauRisque',
              'scoreConfiance',
              'resumeExecutif',
              'signauxComportementaux',
              'recommandationAction',
              'mesuresPreventives',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsedAudit = JSON.parse(rawText);
      res.json({
        audit: {
          ...parsedAudit,
          generatedAt: new Date().toISOString(),
          model: 'gemini-4-hydrogen',
        },
      });
    } catch (error) {
      console.error('Erreur audit Gemini:', error);
      const message = error instanceof Error ? error.message : 'Erreur interne du serveur.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/supervisor/ai-draft', async (req, res) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'Authentification requise.' });
        return;
      }

      const idToken = authHeader.slice('Bearer '.length).trim();
      const claims = await verifyFirebaseBearerToken(idToken);

      if (
        !claims.email ||
        claims.email.toLowerCase() !== ADMIN_EMAIL ||
        claims.email_verified !== true
      ) {
        res.status(403).json({
          error: 'Accès réservé au compte superviseur vérifié.',
        });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'Clé GEMINI_API_KEY absente sur le serveur.',
        });
        return;
      }

      const body = (req.body || {}) as {
        kind?: unknown;
        context?: Record<string, unknown>;
      };
      const kind = body.kind;
      if (kind !== 'support' && kind !== 'private_message' && kind !== 'announcement') {
        res.status(400).json({
          error: 'Type de suggestion invalide (support, private_message ou announcement).',
        });
        return;
      }

      const ctx = body.context && typeof body.context === 'object' ? body.context : {};
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      let prompt = '';
      if (kind === 'support') {
        const userName = typeof ctx.userName === 'string' ? ctx.userName.slice(0, 80) : 'Membre';
        const category = typeof ctx.category === 'string' ? ctx.category.slice(0, 80) : 'Assistance';
        const subject = typeof ctx.subject === 'string' ? ctx.subject.slice(0, 200) : '';
        const rawMsg =
          typeof ctx.message === 'string'
            ? ctx.message
            : typeof ctx.userMessage === 'string'
              ? ctx.userMessage
              : '';
        const message = rawMsg.slice(0, 1500);
        const currentDraft = typeof ctx.currentDraft === 'string' ? ctx.currentDraft.slice(0, 800) : '';
        prompt = `Rédige une réponse officielle claire, bienveillante et utile en français pour ce ticket support DogDate (Rennes Métropole) :\n- Membre : ${userName}\n- Catégorie : ${category}\n- Objet : ${subject}\n- Message du membre : ${message}\n${currentDraft ? `- Ébauche ou consigne du superviseur : ${currentDraft}\n` : ''}La réponse doit faire 2 à 5 phrases, rassurer l'utilisateur, proposer une solution concrète et rester sobre et professionnelle.`;
      } else if (kind === 'private_message') {
        const rawName =
          typeof ctx.recipientName === 'string'
            ? ctx.recipientName
            : typeof ctx.memberName === 'string'
              ? ctx.memberName
              : 'Membre';
        const rawSector =
          typeof ctx.recipientSector === 'string'
            ? ctx.recipientSector
            : typeof ctx.sector === 'string'
              ? ctx.sector
              : 'Rennes Métropole';
        const rawTopic =
          typeof ctx.topic === 'string'
            ? ctx.topic
            : typeof ctx.reason === 'string'
              ? ctx.reason
              : 'Suivi communauté';
        const recipientName = rawName.slice(0, 80);
        const recipientSector = rawSector.slice(0, 80);
        const topic = rawTopic.slice(0, 500);
        const currentDraft = typeof ctx.currentDraft === 'string' ? ctx.currentDraft.slice(0, 800) : '';
        prompt = `Rédige un message privé direct envoyé par l'équipe de supervision DogDate à un membre :\n- Destinataire : ${recipientName} (${recipientSector})\n- Contexte / motif : ${topic}\n${currentDraft ? `- Brouillon ou indications : ${currentDraft}\n` : ''}Le message doit être poli, personnalisé, direct (2 à 4 phrases en français), prêt à être envoyé dans la messagerie de l'app.`;
      } else {
        const priority = typeof ctx.priority === 'string' ? ctx.priority.slice(0, 30) : 'info';
        const titleHint = typeof ctx.title === 'string' ? ctx.title.slice(0, 140) : '';
        const rawDraftHint =
          typeof ctx.draft === 'string'
            ? ctx.draft
            : typeof ctx.objective === 'string'
              ? ctx.objective
              : '';
        const draftHint = rawDraftHint.slice(0, 800);
        prompt = `Rédige un titre court et le texte d'une annonce officielle destinée à toute la communauté DogDate à Rennes Métropole :\n- Priorité : ${priority}\n- Idée de titre : ${titleHint || 'Nouveauté ou information communauté Rennes'}\n- Consignes / contexte : ${draftHint || 'Rappel convivial sur les rencontres bienveillantes, les balades et l’entraide entre membres'}\nProduis un titre accrocheur mais sobre (max 80 caractères) et un message clair en français (2 à 4 phrases).`;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            "Tu es l'assistant rédactionnel du superviseur de DogDate (Rennes Métropole), une application de rencontres entre personnes partageant l'amour des animaux et d'entraide locale. Tu écris exclusivement en français naturel, chaleureux, respectueux et précis, sans jargon technique.",
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "Titre court proposé (surtout utile pour les annonces officielles).",
              },
              draft: {
                type: Type.STRING,
                description: "Texte complet prêt à être relu et envoyé par le superviseur.",
              },
            },
            required: ['draft'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as { title?: string; draft?: string };
      res.json({
        title: typeof parsed.title === 'string' ? parsed.title.trim() : '',
        draft: typeof parsed.draft === 'string' ? parsed.draft.trim() : '',
        model: 'gemini-4-hydrogen',
      });
    } catch (error) {
      console.error('Erreur suggestion IA superviseur:', error);
      const message = error instanceof Error ? error.message : 'Erreur lors de la génération IA.';
      res.status(500).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Serveur DogDate Rennes actif sur le port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Échec du démarrage serveur:', err);
  process.exit(1);
});
