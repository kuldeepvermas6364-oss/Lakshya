import {
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type ConfirmationResult,
  type User,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { auth, db, firebaseConfigured } from "./firebase";
import { validateEmail, validateFullName } from "./validation";

function requireFirebaseConfig() {
  if (!firebaseConfigured) {
    throw new Error("Firebase is not configured. Check your Firebase project configuration.");
  }
}

async function syncUserProfile(uid: string, data: Record<string, unknown>) {
  try {
    const safePatch: Record<string, unknown> = { ...data, updatedAt: Date.now() };
    delete safePatch.role;
    delete safePatch.suspended;
    delete safePatch.proAccess;
    await setDoc(doc(db, "users", uid), safePatch, { merge: true });
  } catch (error) {
    console.warn("Lakshya profile sync skipped:", error);
  }
}

function assertCredentials(name: string | undefined, email: string, password: string, registering: boolean) {
  const emailResult = validateEmail(email);
  if (!emailResult.ok) throw new Error(emailResult.error);
  if (registering) {
    const nameResult = validateFullName(name ?? "");
    if (!nameResult.ok) throw new Error(nameResult.error);
  }
  if (typeof password !== "string" || password.length < 6 || password.length > 128) {
    throw new Error("Password must be between 6 and 128 characters.");
  }
}

export async function registerUser(name: string, email: string, password: string) {
  requireFirebaseConfig();
  assertCredentials(name, email, password, true);
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedName = name.trim().replace(/\s+/g, " ");
  const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
  await updateProfile(credential.user, { displayName: normalizedName });
  const now = Date.now();
  await setDoc(
    doc(db, "users", credential.user.uid),
    {
      uid: credential.user.uid,
      displayName: normalizedName,
      email: normalizedEmail,
      createdAt: now,
      updatedAt: now,
      isOnline: true,
      onboardingComplete: false,
    },
    { merge: true },
  );
  return credential.user;
}

export async function loginUser(email: string, password: string) {
  requireFirebaseConfig();
  assertCredentials(undefined, email, password, false);
  const credential = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  void syncUserProfile(credential.user.uid, {
    uid: credential.user.uid,
    displayName: credential.user.displayName ?? "Lakshya Student",
    email: credential.user.email ?? email.trim().toLowerCase(),
    isOnline: true,
  });
  return credential.user;
}

export async function loginWithGoogle() {
  requireFirebaseConfig();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const credential = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
  void syncUserProfile(credential.user.uid, {
    uid: credential.user.uid,
    displayName: credential.user.displayName ?? "Lakshya Student",
    email: credential.user.email ?? "",
    photoURL: credential.user.photoURL ?? "",
    isOnline: true,
  });
  return credential.user;
}

export function createPhoneVerifier(containerId: string) {
  requireFirebaseConfig();
  return new RecaptchaVerifier(auth, containerId, { size: "invisible" });
}

export async function requestPhoneCode(phone: string, verifier: RecaptchaVerifier): Promise<ConfirmationResult> {
  requireFirebaseConfig();
  const normalizedPhone = phone.trim();
  if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
    throw new Error("Enter your phone number with country code, for example +919876543210.");
  }
  return signInWithPhoneNumber(auth, normalizedPhone, verifier);
}

export async function verifyPhoneCode(confirmation: ConfirmationResult, code: string) {
  requireFirebaseConfig();
  const normalizedCode = code.trim();
  if (!/^\d{6}$/.test(normalizedCode)) {
    throw new Error("Enter the 6-digit verification code.");
  }
  const credential = await confirmation.confirm(normalizedCode);
  void syncUserProfile(credential.user.uid, {
    uid: credential.user.uid,
    phoneNumber: credential.user.phoneNumber ?? "",
    displayName: credential.user.displayName ?? "Lakshya Student",
    isOnline: true,
  });
  return credential.user;
}

export async function resetPassword(email: string) {
  requireFirebaseConfig();
  const result = validateEmail(email);
  if (!result.ok) throw new Error(result.error);
  await sendPasswordResetEmail(auth, result.value.toLowerCase());
}

export async function logoutUser() {
  requireFirebaseConfig();
  const user = auth.currentUser;
  if (user) {
    await syncUserProfile(user.uid, { isOnline: false });
  }
  await signOut(auth);
}

export async function getUserProfile(uid: string) {
  requireFirebaseConfig();
  const snapshot = await getDoc(doc(db, "users", uid));
  return snapshot.exists() ? (snapshot.data() as Record<string, unknown>) : null;
}

export function subscribeToAuth(callback: (user: User | null) => void) {
  if (!firebaseConfigured) {
    callback(null);
    return () => undefined;
  }
  return onAuthStateChanged(auth, callback);
}
