import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';

export const firebaseConfig = {
  apiKey: 'AIzaSyBrvtQ5wEBNj93vFWiJLvKhWQ0IMN3g-qQ',
  authDomain: 'financia-muri.firebaseapp.com',
  projectId: 'financia-muri',
  storageBucket: 'financia-muri.firebasestorage.app',
  messagingSenderId: '1068268067984',
  appId: '1:1068268067984:web:77cb37ca6b116c5f774c15',
  measurementId: 'G-CYHEEH43XY',
};

export const firebaseApp = initializeApp(firebaseConfig);

// Safe Analytics init (won't crash if blocked by browser privacy extensions)
void isAnalyticsSupported()
  .then((supported) => {
    if (supported) {
      getAnalytics(firebaseApp);
    }
  })
  .catch(() => {
    // Ignore analytics blockers
  });

// Firestore with multi-tab offline cache + ignoreUndefinedProperties
export const firestoreDb = initializeFirestore(firebaseApp, {
  ignoreUndefinedProperties: true,
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});

export const firebaseAuth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();

export async function loginWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(firebaseAuth, googleProvider);
  return cred.user;
}

export async function logoutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}

export function subscribeAuthUser(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(firebaseAuth, callback);
}

