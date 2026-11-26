import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const NAMED_FIRESTORE_DATABASE_ID =
  'ai-studio-android-dogdate-6c78495a-191d-4d05-9f84-df62fee89095';

const app = initializeApp(firebaseConfig);

// Initialise impérativement Firestore avec la base nommée Android (jamais "(default)")
export const db = getFirestore(
  app,
  firebaseConfig.firestoreDatabaseId || NAMED_FIRESTORE_DATABASE_ID
);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const githubProvider = new GithubAuthProvider();

export const ADMIN_EMAIL = 'servicesp12345@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function formatFirestoreErrorMessage(
  error: unknown,
  fallback = 'Une erreur est survenue lors de la communication avec le service.'
): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('permission') || raw.includes('PERMISSION_DENIED')) {
    return 'Autorisation insuffisante pour effectuer cette action avec votre session actuelle.';
  }
  if (raw.includes('unavailable') || raw.includes('offline')) {
    return 'Connexion momentanément indisponible. Vérifiez votre réseau et réessayez.';
  }
  return fallback;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error(
        'Connexion Firestore hors ligne : vérifiez la configuration Firebase.'
      );
    }
  }
}

void testConnection();
