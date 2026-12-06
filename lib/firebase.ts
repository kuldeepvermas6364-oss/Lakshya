import { getApps, getApp, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getStorage, type FirebaseStorage } from "firebase/storage";
import { getDatabase, type Database } from "firebase/database";
import { getFirestore, type Firestore } from "firebase/firestore";
import firebaseAppletConfig from "../firebase-applet-config.json";

const envDatabaseUrl = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "";

const resolvedConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || firebaseAppletConfig.apiKey || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || firebaseAppletConfig.storageBucket || "",
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || firebaseAppletConfig.appId || "",
  ...(envDatabaseUrl ? { databaseURL: envDatabaseUrl } : {}),
};

export const firestoreDatabaseId =
  process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE_ID ||
  firebaseAppletConfig.firestoreDatabaseId ||
  "(default)";

export const firebaseProjectId = resolvedConfig.projectId;
export const realtimeDbConfigured = Boolean(envDatabaseUrl);

export const firebaseConfigured = Boolean(
  resolvedConfig.apiKey &&
    resolvedConfig.authDomain &&
    resolvedConfig.projectId &&
    resolvedConfig.appId,
);

const firebaseConfig = firebaseConfigured
  ? resolvedConfig
  : {
      apiKey: "missing-firebase-config",
      authDomain: "localhost",
      projectId: "lakshya-unconfigured",
      storageBucket: "lakshya-unconfigured.appspot.com",
      messagingSenderId: "000000000000",
      appId: "1:000000000000:web:0000000000000000000000",
    };

function createFirebaseApp(): FirebaseApp {
  try {
    return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  } catch (error) {
    console.error("Lakshya Firebase initialization failed:", error);
    throw error;
  }
}

export const firebaseApp = createFirebaseApp();

export const auth: Auth = getAuth(firebaseApp);
export const storage: FirebaseStorage = getStorage(firebaseApp);
export const db: Firestore = getFirestore(firebaseApp, firestoreDatabaseId);
export const realtimeDb: Database | null = realtimeDbConfigured ? getDatabase(firebaseApp) : null;
