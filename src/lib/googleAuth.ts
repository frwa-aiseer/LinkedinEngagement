import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const REQUESTED_SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
export const REQUESTED_SHEETS_SCOPE_LABEL =
  'Read-only access to Google Sheets (https://www.googleapis.com/auth/spreadsheets.readonly)';

const SCOPES = [REQUESTED_SHEETS_SCOPE] as const;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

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
  await auth.signOut();
}
