import { FirebaseOptions, initializeApp } from 'firebase/app';
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';

export const REQUESTED_SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
export const REQUESTED_SHEETS_SCOPE_LABEL =
  'Read-only access to Google Sheets (https://www.googleapis.com/auth/spreadsheets.readonly)';

const SCOPES = [REQUESTED_SHEETS_SCOPE] as const;

type OptionalConfigModule = { default?: FirebaseOptions } & FirebaseOptions;

/**
 * Loads Firebase Web App configuration from VITE_FIREBASE_* environment variables first,
 * falling back to an optional, gitignored local firebase-applet-config.json file when present.
 * Using import.meta.glob keeps builds working cleanly in clones where firebase-applet-config.json
 * is excluded from version control.
 */
function resolveFirebaseWebConfig(): FirebaseOptions | null {
  const envApiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim();
  const envAuthDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const envProjectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const envAppId = import.meta.env.VITE_FIREBASE_APP_ID?.trim();

  if (envApiKey && envAuthDomain && envProjectId && envAppId) {
    return {
      apiKey: envApiKey,
      authDomain: envAuthDomain,
      projectId: envProjectId,
      appId: envAppId,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
    };
  }

  const localModules = import.meta.glob<OptionalConfigModule>(
    '../../firebase-applet-config.json',
    { eager: true },
  );
  const localMod = Object.values(localModules)[0];
  const candidate = localMod?.default ?? localMod;

  if (
    candidate &&
    typeof candidate.apiKey === 'string' &&
    candidate.apiKey.trim() !== '' &&
    typeof candidate.projectId === 'string' &&
    candidate.projectId.trim() !== '' &&
    typeof candidate.authDomain === 'string' &&
    candidate.authDomain.trim() !== ''
  ) {
    return {
      apiKey: candidate.apiKey,
      authDomain: candidate.authDomain,
      projectId: candidate.projectId,
      appId: candidate.appId,
      storageBucket: candidate.storageBucket,
      messagingSenderId: candidate.messagingSenderId,
    };
  }

  return null;
}

const resolvedConfig = resolveFirebaseWebConfig();
const auth: Auth | null = resolvedConfig ? getAuth(initializeApp(resolvedConfig)) : null;

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

// Strictly in-memory OAuth access token cache — NEVER stored in localStorage or sessionStorage.
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export function isGoogleSheetsAuthConfigured(): boolean {
  return auth !== null;
}

export interface AuthInitCallbacks {
  onSignedInWithToken: (user: User, accessToken: string) => void;
  onNeedsReauth: (user: User | null) => void;
}

/**
 * Subscribes to Firebase Auth state changes.
 * Because OAuth access tokens are intentionally kept in memory only (never in localStorage),
 * a fresh page reload where Firebase remembers the signed-in user will invoke onNeedsReauth(user)
 * so the UI can clearly request fresh authorization.
 */
export function initGoogleSheetsAuth(callbacks: AuthInitCallbacks): () => void {
  if (!auth) {
    cachedAccessToken = null;
    callbacks.onNeedsReauth(null);
    return () => {};
  }

  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      callbacks.onSignedInWithToken(user, cachedAccessToken);
      return;
    }

    if (!isSigningIn) {
      cachedAccessToken = null;
      callbacks.onNeedsReauth(user);
    }
  });
}

/**
 * Triggers interactive Google Sign-In popup requesting strictly the read-only Sheets scope.
 */
export async function signInForSheetsReadOnly(): Promise<{ user: User; accessToken: string }> {
  if (!auth) {
    throw new Error(
      'Google Sheets sign-in is not configured in this copy. Add VITE_FIREBASE_* environment variables or a local untracked firebase-applet-config.json file (see firebase-applet-config.example.json). Manual drafts still work.',
    );
  }

  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google Sign-In succeeded, but no Sheets access token was returned. Please grant read-only Sheets access.',
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getInMemoryAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearInMemoryAccessToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogleSheets(): Promise<void> {
  cachedAccessToken = null;
  if (auth) {
    await auth.signOut();
  }
}
