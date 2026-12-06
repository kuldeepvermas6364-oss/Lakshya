import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { auth, db, firebaseConfigured } from "./firebase";
import { OperationType, handleFirestoreError } from "./firebase-errors";

export const DEFAULT_OWNER_EMAIL = "did78994@gmail.com";

export function getConfiguredOwnerEmail(): string {
  return (process.env.NEXT_PUBLIC_OWNER_EMAIL || DEFAULT_OWNER_EMAIL).trim().toLowerCase();
}

export type AppFeaturesConfig = {
  aiTutor: boolean;
  aiImage: boolean;
  community: boolean;
  friendsAndMessages: boolean;
  music: boolean;
  career: boolean;
  storage: boolean;
  practiceAndQuiz: boolean;
};

export type AppGlobalConfig = {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowGuestMode: boolean;
  allowSignups: boolean;
  proEarlyAccessOpen: boolean;
  proHeadline: string;
  announcementEnabled: boolean;
  announcementTitle: string;
  announcementText: string;
  announcementTone: "info" | "success" | "warning";
  announcementLink: string;
  broadcastTitle: string;
  broadcastMessage: string;
  broadcastAt: number;
  features: AppFeaturesConfig;
  updatedAt: number;
  updatedBy: string;
};

export const DEFAULT_APP_CONFIG: AppGlobalConfig = {
  maintenanceMode: false,
  maintenanceMessage: "Lakshya is undergoing a scheduled upgrade. Please check back in a few minutes.",
  allowGuestMode: true,
  allowSignups: true,
  proEarlyAccessOpen: true,
  proHeadline: "Offline Study Packs & Custom Mock Exam Engine",
  announcementEnabled: false,
  announcementTitle: "",
  announcementText: "",
  announcementTone: "info",
  announcementLink: "",
  broadcastTitle: "",
  broadcastMessage: "",
  broadcastAt: 0,
  features: {
    aiTutor: true,
    aiImage: true,
    community: true,
    friendsAndMessages: true,
    music: true,
    career: true,
    storage: true,
    practiceAndQuiz: true,
  },
  updatedAt: 0,
  updatedBy: "",
};

export function normalizeAppConfig(raw: unknown): AppGlobalConfig {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<AppGlobalConfig>;
  const rawFeatures = (input.features && typeof input.features === "object" ? input.features : {}) as Partial<AppFeaturesConfig>;
  return {
    maintenanceMode: Boolean(input.maintenanceMode ?? DEFAULT_APP_CONFIG.maintenanceMode),
    maintenanceMessage:
      typeof input.maintenanceMessage === "string" && input.maintenanceMessage.trim()
        ? input.maintenanceMessage.slice(0, 500)
        : DEFAULT_APP_CONFIG.maintenanceMessage,
    allowGuestMode: input.allowGuestMode !== false,
    allowSignups: input.allowSignups !== false,
    proEarlyAccessOpen: input.proEarlyAccessOpen !== false,
    proHeadline:
      typeof input.proHeadline === "string" && input.proHeadline.trim()
        ? input.proHeadline.slice(0, 160)
        : DEFAULT_APP_CONFIG.proHeadline,
    announcementEnabled: Boolean(input.announcementEnabled),
    announcementTitle: typeof input.announcementTitle === "string" ? input.announcementTitle.slice(0, 120) : "",
    announcementText: typeof input.announcementText === "string" ? input.announcementText.slice(0, 400) : "",
    announcementTone:
      input.announcementTone === "success" || input.announcementTone === "warning" ? input.announcementTone : "info",
    announcementLink: typeof input.announcementLink === "string" ? input.announcementLink.slice(0, 200) : "",
    broadcastTitle: typeof input.broadcastTitle === "string" ? input.broadcastTitle.slice(0, 140) : "",
    broadcastMessage: typeof input.broadcastMessage === "string" ? input.broadcastMessage.slice(0, 600) : "",
    broadcastAt: Number(input.broadcastAt || 0),
    features: {
      aiTutor: rawFeatures.aiTutor !== false,
      aiImage: rawFeatures.aiImage !== false,
      community: rawFeatures.community !== false,
      friendsAndMessages: rawFeatures.friendsAndMessages !== false,
      music: rawFeatures.music !== false,
      career: rawFeatures.career !== false,
      storage: rawFeatures.storage !== false,
      practiceAndQuiz: rawFeatures.practiceAndQuiz !== false,
    },
    updatedAt: Number(input.updatedAt || 0),
    updatedBy: typeof input.updatedBy === "string" ? input.updatedBy.slice(0, 128) : "",
  };
}

export function isFeatureEnabledForPath(
  pathname: string,
  features: AppFeaturesConfig,
): { allowed: boolean; moduleName?: string } {
  if (
    pathname === "/ai/image" ||
    pathname === "/study/ai-image" ||
    pathname === "/pollinations-ai" ||
    pathname === "/qwen-ai"
  ) {
    return { allowed: features.aiImage, moduleName: "AI Image Studio" };
  }
  if (pathname === "/ai" || pathname.startsWith("/ai/")) {
    return { allowed: features.aiTutor, moduleName: "Lakshya AI Tutor" };
  }
  if (pathname === "/community" || pathname === "/groups") {
    return { allowed: features.community, moduleName: "Community & Study Spaces" };
  }
  if (pathname === "/friends" || pathname === "/messages") {
    return { allowed: features.friendsAndMessages, moduleName: "Friends & Messaging" };
  }
  if (pathname === "/music") {
    return { allowed: features.music, moduleName: "Lakshya Music" };
  }
  if (pathname === "/career") {
    return { allowed: features.career, moduleName: "Career Tracker" };
  }
  if (pathname === "/storage") {
    return { allowed: features.storage, moduleName: "Media Storage" };
  }
  if (pathname === "/practice" || pathname === "/quiz" || pathname === "/pyq" || pathname === "/study/pyq") {
    return { allowed: features.practiceAndQuiz, moduleName: "Practice & PYQ Engine" };
  }
  return { allowed: true };
}

export function subscribeToAppConfig(onData: (config: AppGlobalConfig) => void): () => void {
  if (!firebaseConfigured) {
    onData(DEFAULT_APP_CONFIG);
    return () => undefined;
  }

  let active = true;
  const unsub = onSnapshot(
    doc(db, "appConfig", "global"),
    (snap) => {
      if (!active) return;
      if (snap.exists()) {
        onData(normalizeAppConfig(snap.data()));
      } else {
        onData(DEFAULT_APP_CONFIG);
      }
    },
    () => {
      if (active) onData(DEFAULT_APP_CONFIG);
    },
  );

  return () => {
    active = false;
    unsub();
  };
}

export type OwnerVerificationResult = {
  isOwner: boolean;
  isPermanentOwner: boolean;
  accessRole: "owner" | "admin" | "none";
  reason: string;
  email: string;
  emailVerified: boolean;
  uid: string;
  hasFirestoreAdminDoc: boolean;
  hasRtdbAdminFlag: boolean;
  serverVerified: boolean;
};

export async function verifyOwnerAccess(user: User | null): Promise<OwnerVerificationResult> {
  if (!user) {
    return {
      isOwner: false,
      isPermanentOwner: false,
      accessRole: "none",
      reason: "Sign in with the Permanent Owner or an Owner-authorized Admin account.",
      email: "",
      emailVerified: false,
      uid: "",
      hasFirestoreAdminDoc: false,
      hasRtdbAdminFlag: false,
      serverVerified: false,
    };
  }

  const email = (user.email || "").trim().toLowerCase();
  const ownerEmail = getConfiguredOwnerEmail();
  const emailMatches = Boolean(email && email === ownerEmail);

  let hasFirestoreAdminDoc = false;
  let firestoreAdminActive = false;
  let hasActiveInvite = false;
  let inviteExplicitlyDisabled = false;
  let serverVerified = false;
  let serverEmailMatches = false;

  try {
    const idToken = await user.getIdToken();
    const res = await fetch("/api/admin/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ idToken }),
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { verified?: boolean; isOwnerEmail?: boolean };
      serverVerified = Boolean(data.verified);
      serverEmailMatches = Boolean(data.isOwnerEmail);
    }
  } catch {
    // Server check optional when offline; Firestore security rules still enforce ownership.
  }

  try {
    const fsAdmin = await getDoc(doc(db, "admins", user.uid));
    if (fsAdmin.exists()) {
      hasFirestoreAdminDoc = true;
      firestoreAdminActive = fsAdmin.data()?.active !== false;
    }
  } catch {
    hasFirestoreAdminDoc = false;
  }

  if (email && email !== ownerEmail) {
    try {
      const inviteSnap = await getDoc(doc(db, "adminInvites", email));
      if (inviteSnap.exists()) {
        const inv = inviteSnap.data() as { active?: boolean; uid?: string };
        if (inv.active === true) {
          if (user.emailVerified || (inv.uid && inv.uid === user.uid) || firestoreAdminActive) {
            hasActiveInvite = true;
          }
        } else {
          inviteExplicitlyDisabled = true;
        }
      }
    } catch {
      hasActiveInvite = false;
    }
  }

  const isPermanentOwner = Boolean((emailMatches || serverEmailMatches) && user.emailVerified);
  const isDelegatedAdmin = Boolean(
    !isPermanentOwner &&
      !inviteExplicitlyDisabled &&
      ((hasFirestoreAdminDoc && firestoreAdminActive) || hasActiveInvite),
  );
  const isOwner = isPermanentOwner || isDelegatedAdmin;
  const accessRole: "owner" | "admin" | "none" = isPermanentOwner
    ? "owner"
    : isDelegatedAdmin
      ? "admin"
      : "none";

  let reason = "";
  if (!isOwner) {
    if (emailMatches && !user.emailVerified) {
      reason = "Your owner email matches, but email verification is required (or sign in with Google using your owner email).";
    } else if (inviteExplicitlyDisabled) {
      reason = "Admin access for this email has been paused or revoked by the Permanent Owner.";
    } else {
      reason = `Access restricted to Permanent Owner (${ownerEmail}) or Admin IDs authorized by the Owner.`;
    }
  }

  return {
    isOwner,
    isPermanentOwner,
    accessRole,
    reason,
    email,
    emailVerified: user.emailVerified,
    uid: user.uid,
    hasFirestoreAdminDoc,
    hasRtdbAdminFlag: hasFirestoreAdminDoc,
    serverVerified,
  };
}

export async function bootstrapOwnerAdminRecords(user: User): Promise<void> {
  const email = (user.email || "").trim().toLowerCase();
  const isPermanent = Boolean(email && email === getConfiguredOwnerEmail() && user.emailVerified);
  await setDoc(
    doc(db, "admins", user.uid),
    {
      uid: user.uid,
      email,
      role: isPermanent ? "owner" : "admin",
      active: true,
      grantedAt: Date.now(),
      grantedBy: user.uid,
    },
    { merge: true },
  ).catch((err) => handleFirestoreError(err, OperationType.WRITE, `admins/${user.uid}`));
}

export async function writeAdminAuditLog(
  actor: { uid: string; email: string },
  action: string,
  target: string,
  details: string,
): Promise<void> {
  const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, "adminLogs", id), {
      actorUid: actor.uid,
      actorEmail: actor.email.slice(0, 254),
      action: action.slice(0, 80),
      target: target.slice(0, 160),
      details: details.slice(0, 500),
      createdAt: Date.now(),
    });
  } catch {
    // Audit log failures should not block primary owner control actions
  }
}

export async function saveAppGlobalConfig(
  config: AppGlobalConfig,
  actor: { uid: string; email: string },
): Promise<void> {
  const sanitized = normalizeAppConfig({
    ...config,
    updatedAt: Date.now(),
    updatedBy: actor.uid.slice(0, 128),
  });

  await setDoc(doc(db, "appConfig", "global"), sanitized, { merge: true }).catch((err) =>
    handleFirestoreError(err, OperationType.WRITE, "appConfig/global"),
  );

  await writeAdminAuditLog(
    actor,
    "UPDATE_APP_CONFIG",
    "appConfig/global",
    `Maintenance=${sanitized.maintenanceMode}, Guest=${sanitized.allowGuestMode}, Signups=${sanitized.allowSignups}, Announcement=${sanitized.announcementEnabled}`,
  );
}

export type AdminUserItem = {
  uid: string;
  displayName: string;
  email: string;
  classLevel: string;
  stream: string;
  role: "student" | "moderator" | "admin";
  suspended: boolean;
  proAccess: boolean;
  isOnline: boolean;
  streak: number;
  updatedAt: number;
};

export type AdminPostItem = {
  id: string;
  authorId: string;
  authorName: string;
  tag: string;
  text: string;
  likes: number;
  commentsCount: number;
  createdAt: number;
};

export type AdminCommunityItem = {
  id: string;
  name: string;
  category: string;
  ownerId: string;
  memberCount: number;
};

export type AdminReportItem = {
  id: string;
  reporterId: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: string;
  status: "open" | "reviewed" | "resolved" | "dismissed";
  createdAt: number;
};

export type AdminAuditLogItem = {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt: number;
};

export type AdminInviteItem = {
  email: string;
  displayName: string;
  uid: string;
  role: "admin";
  active: boolean;
  passwordEnabled: boolean;
  grantedAt: number;
  grantedBy: string;
  grantedByUid: string;
};

export type AdminDashboardSnapshot = {
  config: AppGlobalConfig;
  users: AdminUserItem[];
  posts: AdminPostItem[];
  communities: AdminCommunityItem[];
  reports: AdminReportItem[];
  logs: AdminAuditLogItem[];
  adminInvites: AdminInviteItem[];
  warnings: string[];
};

export async function loadAdminDashboardData(isPermanentOwner = false): Promise<AdminDashboardSnapshot> {
  const warnings: string[] = [];

  const [fsUsersSnap, fsPostsSnap, fsCommunitiesSnap, fsReportsSnap, fsLogsSnap, fsConfigSnap, fsInvitesSnap] =
    await Promise.all([
      getDocs(query(collection(db, "users"), limit(80))).catch(() => {
        warnings.push("Firestore users read restricted — ensure Firestore rules are deployed.");
        return null;
      }),
      getDocs(query(collection(db, "posts"), limit(80))).catch(() => {
        warnings.push("Firestore posts read restricted — ensure Firestore rules are deployed.");
        return null;
      }),
      getDocs(query(collection(db, "communities"), limit(60))).catch(() => null),
      getDocs(query(collection(db, "reports"), limit(50))).catch(() => {
        warnings.push("Firestore reports queue requires deployed owner rules.");
        return null;
      }),
      getDocs(query(collection(db, "adminLogs"), limit(40))).catch(() => null),
      getDoc(doc(db, "appConfig", "global")).catch(() => null),
      isPermanentOwner ? getDocs(query(collection(db, "adminInvites"), limit(60))).catch(() => null) : Promise.resolve(null),
    ]);

  const users: AdminUserItem[] = [];
  if (fsUsersSnap) {
    fsUsersSnap.docs.forEach((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      const roleRaw = String(d.role || "student");
      const role = roleRaw === "admin" || roleRaw === "moderator" ? roleRaw : "student";
      const stats = (d.stats && typeof d.stats === "object" ? d.stats : {}) as Record<string, unknown>;
      users.push({
        uid: docSnap.id,
        displayName: String(d.displayName || "Lakshya Student"),
        email: String(d.email || ""),
        classLevel: String(d.classLevel || "Class 12"),
        stream: String(d.stream || "PCM"),
        role,
        suspended: Boolean(d.suspended),
        proAccess: Boolean(d.proAccess),
        isOnline: Boolean(d.isOnline),
        streak: Number(stats.currentStreak || 0),
        updatedAt: Number(d.updatedAt || 0),
      });
    });
    users.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  const posts: AdminPostItem[] = [];
  if (fsPostsSnap) {
    fsPostsSnap.docs.forEach((docSnap) => {
      const p = docSnap.data() as Record<string, unknown>;
      const likesBy = p?.likesBy && typeof p.likesBy === "object" ? Object.keys(p.likesBy as object).length : 0;
      posts.push({
        id: docSnap.id,
        authorId: String(p?.authorId || ""),
        authorName: String(p?.authorName || "Student"),
        tag: String(p?.tag || "Discussion"),
        text: String(p?.text || ""),
        likes: likesBy || Number(p?.likes || 0),
        commentsCount: Number(p?.replies || 0),
        createdAt: Number(p?.createdAt || 0),
      });
    });
    posts.sort((a, b) => b.createdAt - a.createdAt);
  }

  const communities: AdminCommunityItem[] = [];
  if (fsCommunitiesSnap) {
    fsCommunitiesSnap.docs.forEach((docSnap) => {
      const c = docSnap.data() as Record<string, unknown>;
      communities.push({
        id: docSnap.id,
        name: String(c?.name || "Study Space"),
        category: String(c?.category || "Study"),
        ownerId: String(c?.ownerId || ""),
        memberCount: Number(c?.memberCount || 1),
      });
    });
  }

  const reports: AdminReportItem[] = [];
  if (fsReportsSnap) {
    fsReportsSnap.docs.forEach((docSnap) => {
      const r = docSnap.data() as Record<string, unknown>;
      const statusRaw = String(r.status || "open");
      const status =
        statusRaw === "reviewed" || statusRaw === "resolved" || statusRaw === "dismissed" ? statusRaw : "open";
      reports.push({
        id: docSnap.id,
        reporterId: String(r.reporterId || ""),
        targetType: String(r.targetType || "post"),
        targetId: String(r.targetId || ""),
        reason: String(r.reason || "Flagged content"),
        details: String(r.details || ""),
        status,
        createdAt: Number(r.createdAt || 0),
      });
    });
    reports.sort((a, b) => b.createdAt - a.createdAt);
  }

  const logs: AdminAuditLogItem[] = [];
  if (fsLogsSnap) {
    fsLogsSnap.docs.forEach((docSnap) => {
      const l = docSnap.data() as Record<string, unknown>;
      logs.push({
        id: docSnap.id,
        actorUid: String(l.actorUid || ""),
        actorEmail: String(l.actorEmail || ""),
        action: String(l.action || ""),
        target: String(l.target || ""),
        details: String(l.details || ""),
        createdAt: Number(l.createdAt || 0),
      });
    });
    logs.sort((a, b) => b.createdAt - a.createdAt);
  }

  const adminInvites: AdminInviteItem[] = [];
  if (fsInvitesSnap) {
    fsInvitesSnap.docs.forEach((docSnap) => {
      const i = docSnap.data() as Record<string, unknown>;
      adminInvites.push({
        email: String(i.email || docSnap.id).toLowerCase(),
        displayName: String(i.displayName || ""),
        uid: String(i.uid || ""),
        role: "admin",
        active: i.active !== false,
        passwordEnabled: Boolean(i.passwordEnabled),
        grantedAt: Number(i.grantedAt || 0),
        grantedBy: String(i.grantedBy || ""),
        grantedByUid: String(i.grantedByUid || ""),
      });
    });
    adminInvites.sort((a, b) => b.grantedAt - a.grantedAt);
  }

  const configSource = fsConfigSnap?.exists() ? fsConfigSnap.data() : DEFAULT_APP_CONFIG;

  return {
    config: normalizeAppConfig(configSource),
    users,
    posts,
    communities,
    reports,
    logs,
    adminInvites,
    warnings,
  };
}

export async function updateUserAdminControl(
  targetUid: string,
  patch: Partial<Pick<AdminUserItem, "role" | "suspended" | "proAccess">>,
  actor: { uid: string; email: string },
): Promise<void> {
  if (!targetUid) throw new Error("Missing user ID.");
  if (targetUid === actor.uid && patch.suspended) {
    throw new Error("The owner account cannot be suspended.");
  }

  const payload = { ...patch, updatedAt: Date.now() };
  await setDoc(doc(db, "users", targetUid), payload, { merge: true }).catch((err) =>
    handleFirestoreError(err, OperationType.WRITE, `users/${targetUid}`),
  );

  await writeAdminAuditLog(
    actor,
    "UPDATE_USER_ACCESS",
    `users/${targetUid}`,
    Object.entries(patch)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(", "),
  );
}

export async function deleteCommunityPostAsOwner(
  postId: string,
  actor: { uid: string; email: string },
): Promise<void> {
  await deleteDoc(doc(db, "posts", postId)).catch((err) =>
    handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`),
  );
  await writeAdminAuditLog(actor, "DELETE_POST", `posts/${postId}`, "Removed community post");
}

export async function deleteCommunitySpaceAsOwner(
  communityId: string,
  actor: { uid: string; email: string },
): Promise<void> {
  await deleteDoc(doc(db, "communities", communityId)).catch((err) =>
    handleFirestoreError(err, OperationType.DELETE, `communities/${communityId}`),
  );
  await writeAdminAuditLog(actor, "DELETE_COMMUNITY", `communities/${communityId}`, "Removed study space");
}

export async function updateReportStatusAsOwner(
  reportId: string,
  status: "reviewed" | "resolved" | "dismissed",
  actor: { uid: string; email: string },
): Promise<void> {
  try {
    await updateDoc(doc(db, "reports", reportId), {
      status,
      reviewedAt: Date.now(),
      reviewedBy: actor.uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
  await writeAdminAuditLog(actor, "MODERATE_REPORT", `reports/${reportId}`, `Status -> ${status}`);
}

export async function sendGlobalBroadcastAsOwner(
  currentConfig: AppGlobalConfig,
  title: string,
  message: string,
  actor: { uid: string; email: string },
): Promise<AppGlobalConfig> {
  const cleanTitle = title.trim().slice(0, 140);
  const cleanMessage = message.trim().slice(0, 600);
  if (!cleanTitle || !cleanMessage) {
    throw new Error("Enter both a broadcast title and message.");
  }

  const nextConfig = normalizeAppConfig({
    ...currentConfig,
    broadcastTitle: cleanTitle,
    broadcastMessage: cleanMessage,
    broadcastAt: Date.now(),
    updatedAt: Date.now(),
    updatedBy: actor.uid,
  });

  await saveAppGlobalConfig(nextConfig, actor);
  await writeAdminAuditLog(actor, "SEND_BROADCAST", "appConfig/global", cleanTitle);
  return nextConfig;
}

export async function grantDelegatedAdminAccess(
  input: { email: string; displayName?: string; password?: string },
  actor: User,
): Promise<{ invite: AdminInviteItem; message: string; warning?: string }> {
  const idToken = await actor.getIdToken();
  const res = await fetch("/api/admin/delegated-admins", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      email: input.email,
      displayName: input.displayName || "",
      password: input.password || "",
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    email?: string;
    displayName?: string;
    authAccountCreated?: boolean;
    authAccountExists?: boolean;
    emailPasswordDisabled?: boolean;
    createdUid?: string;
    message?: string;
  };

  if (!res.ok || !data.ok || !data.email) {
    throw new Error(data.error || "Could not grant delegated admin access.");
  }

  const targetEmail = data.email.trim().toLowerCase();
  const now = Date.now();
  const invite: AdminInviteItem = {
    email: targetEmail,
    displayName: (data.displayName || input.displayName || "").trim().slice(0, 80),
    uid: (data.createdUid || "").trim().slice(0, 128),
    role: "admin",
    active: true,
    passwordEnabled: Boolean(data.authAccountCreated || data.authAccountExists),
    grantedAt: now,
    grantedBy: (actor.email || getConfiguredOwnerEmail()).toLowerCase().slice(0, 254),
    grantedByUid: actor.uid.slice(0, 128),
  };

  await setDoc(doc(db, "adminInvites", targetEmail), invite, { merge: true }).catch((err) =>
    handleFirestoreError(err, OperationType.WRITE, `adminInvites/${targetEmail}`),
  );

  if (invite.uid) {
    await setDoc(
      doc(db, "admins", invite.uid),
      {
        uid: invite.uid,
        email: targetEmail,
        role: "admin",
        active: true,
        grantedAt: now,
        grantedBy: actor.uid,
      },
      { merge: true },
    ).catch((err) => handleFirestoreError(err, OperationType.WRITE, `admins/${invite.uid}`));
  }

  await writeAdminAuditLog(
    { uid: actor.uid, email: actor.email || getConfiguredOwnerEmail() },
    "GRANT_ADMIN_ACCESS",
    `adminInvites/${targetEmail}`,
    `PasswordProvisioned=${invite.passwordEnabled}`,
  );

  return {
    invite,
    message: data.message || `Admin access granted for ${targetEmail}.`,
    warning: data.emailPasswordDisabled ? data.message : undefined,
  };
}

export async function toggleDelegatedAdminAccess(
  targetEmailRaw: string,
  active: boolean,
  actor: { uid: string; email: string },
): Promise<void> {
  const targetEmail = targetEmailRaw.trim().toLowerCase();
  if (!targetEmail || targetEmail === getConfiguredOwnerEmail()) {
    throw new Error("The Permanent Root Owner cannot be paused or modified.");
  }

  await updateDoc(doc(db, "adminInvites", targetEmail), { active }).catch((err) =>
    handleFirestoreError(err, OperationType.UPDATE, `adminInvites/${targetEmail}`),
  );

  const adminsSnap = await getDocs(collection(db, "admins")).catch(() => null);
  if (adminsSnap) {
    await Promise.all(
      adminsSnap.docs
        .filter((d) => String(d.data()?.email || "").trim().toLowerCase() === targetEmail && d.id !== actor.uid)
        .map((d) => updateDoc(doc(db, "admins", d.id), { active }).catch(() => undefined)),
    );
  }

  await writeAdminAuditLog(
    actor,
    active ? "RESUME_ADMIN_ACCESS" : "PAUSE_ADMIN_ACCESS",
    `adminInvites/${targetEmail}`,
    `Active=${active}`,
  );
}

export async function revokeDelegatedAdminAccess(
  targetEmailRaw: string,
  actor: { uid: string; email: string },
): Promise<void> {
  const targetEmail = targetEmailRaw.trim().toLowerCase();
  if (!targetEmail || targetEmail === getConfiguredOwnerEmail()) {
    throw new Error("The Permanent Root Owner cannot be revoked.");
  }

  await deleteDoc(doc(db, "adminInvites", targetEmail)).catch((err) =>
    handleFirestoreError(err, OperationType.DELETE, `adminInvites/${targetEmail}`),
  );

  const adminsSnap = await getDocs(collection(db, "admins")).catch(() => null);
  if (adminsSnap) {
    await Promise.all(
      adminsSnap.docs
        .filter((d) => String(d.data()?.email || "").trim().toLowerCase() === targetEmail && d.id !== actor.uid)
        .map((d) => deleteDoc(doc(db, "admins", d.id)).catch(() => undefined)),
    );
  }

  await writeAdminAuditLog(actor, "REVOKE_ADMIN_ACCESS", `adminInvites/${targetEmail}`, "Revoked admin access");
}

export function getAuthUidSafe(): string | null {
  return auth.currentUser?.uid ?? null;
}
