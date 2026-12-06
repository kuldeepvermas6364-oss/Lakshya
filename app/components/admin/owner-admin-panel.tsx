"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  browserPopupRedirectResolver,
  EmailAuthProvider,
  GoogleAuthProvider,
  reauthenticateWithCredential,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  type User,
} from "firebase/auth";
import { GoogleMark, LakshyaIcon } from "../lakshya-icon";
import { auth, firebaseConfigured, firebaseProjectId, firestoreDatabaseId } from "../../../lib/firebase";
import { friendlyAuthError } from "../../../lib/auth-errors";
import { testFirestoreConnection } from "../../../lib/firebase-errors";
import {
  DEFAULT_APP_CONFIG,
  bootstrapOwnerAdminRecords,
  deleteCommunityPostAsOwner,
  deleteCommunitySpaceAsOwner,
  getConfiguredOwnerEmail,
  loadAdminDashboardData,
  saveAppGlobalConfig,
  sendGlobalBroadcastAsOwner,
  updateReportStatusAsOwner,
  updateUserAdminControl,
  verifyOwnerAccess,
  type AdminAuditLogItem,
  type AdminCommunityItem,
  type AdminDashboardSnapshot,
  type AdminPostItem,
  type AdminReportItem,
  type AdminUserItem,
  type AppFeaturesConfig,
  type AppGlobalConfig,
  type OwnerVerificationResult,
} from "../../../lib/admin-config";

type AdminSection = "overview" | "controls" | "users" | "moderation" | "broadcast" | "rules";

const FEATURE_META: Array<{ key: keyof AppFeaturesConfig; label: string; desc: string; icon: string }> = [
  { key: "aiTutor", label: "Lakshya AI Tutor", desc: "AI Chat, Study Coach & Floating Copilot", icon: "sparkles" },
  { key: "aiImage", label: "AI Image Studio", desc: "Diagram, Concept Map & Visual Generator", icon: "image" },
  { key: "community", label: "Community & Study Spaces", desc: "Student feed, comments, groups & spaces", icon: "users" },
  { key: "friendsAndMessages", label: "Friends, Chat & Calls", desc: "Friend requests, DMs & LiveKit calls", icon: "message" },
  { key: "music", label: "Lakshya Music", desc: "Focus soundtrack & preview player", icon: "music" },
  { key: "career", label: "Career & Vacancies", desc: "Exam & vacancy tracker", icon: "briefcase" },
  { key: "storage", label: "Cloud Media Storage", desc: "Cloudinary media gallery & uploads", icon: "folder" },
  { key: "practiceAndQuiz", label: "Practice & PYQ Engine", desc: "MCQs, PYQ intelligence & timed quizzes", icon: "practice" },
];

export default function OwnerAdminPanel({ currentUser }: { currentUser: User | null }) {
  const configuredOwnerEmail = getConfiguredOwnerEmail();

  const [emailInput, setEmailInput] = useState(currentUser?.email || "");
  const [passwordInput, setPasswordInput] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");

  const [unlocked, setUnlocked] = useState(false);
  const [verification, setVerification] = useState<OwnerVerificationResult | null>(null);
  const [section, setSection] = useState<AdminSection>("overview");

  const [loadingData, setLoadingData] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [statusBanner, setStatusBanner] = useState("");
  const [errorBanner, setErrorBanner] = useState("");
  const [firestoreHealthy, setFirestoreHealthy] = useState<boolean | null>(null);

  const [config, setConfig] = useState<AppGlobalConfig>(DEFAULT_APP_CONFIG);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [posts, setPosts] = useState<AdminPostItem[]>([]);
  const [communities, setCommunities] = useState<AdminCommunityItem[]>([]);
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [logs, setLogs] = useState<AdminAuditLogItem[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);

  const [userSearch, setUserSearch] = useState("");
  const [userFilter, setUserFilter] = useState<"all" | "online" | "suspended" | "staff">("all");
  const [postSearch, setPostSearch] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastBusy, setBroadcastBusy] = useState(false);

  useEffect(() => {
    if (currentUser?.email && !emailInput) {
      setEmailInput(currentUser.email);
    }
    if (!currentUser) {
      setUnlocked(false);
      setVerification(null);
    }
  }, [currentUser, emailInput]);

  const refreshDashboard = useCallback(async () => {
    setLoadingData(true);
    setErrorBanner("");
    try {
      const [snapshot, health]: [AdminDashboardSnapshot, { ok: boolean; error?: string }] = await Promise.all([
        loadAdminDashboardData(),
        testFirestoreConnection(),
      ]);
      setConfig(snapshot.config);
      setUsers(snapshot.users);
      setPosts(snapshot.posts);
      setCommunities(snapshot.communities);
      setReports(snapshot.reports);
      setLogs(snapshot.logs);
      setWarnings(snapshot.warnings);
      setFirestoreHealthy(health.ok);
      if (!health.ok && health.error) {
        setWarnings((prev) => Array.from(new Set([...prev, health.error!])));
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not load Firebase admin data.");
    } finally {
      setLoadingData(false);
    }
  }, []);

  async function completeOwnerVerification(signedUser: User) {
    const check = await verifyOwnerAccess(signedUser);
    setVerification(check);

    if (!check.isOwner) {
      setUnlocked(false);
      setAuthError(check.reason || "This account does not have owner permission.");
      return;
    }

    if (!check.hasFirestoreAdminDoc) {
      await bootstrapOwnerAdminRecords(signedUser).catch(() => null);
      const refreshed = await verifyOwnerAccess(signedUser);
      setVerification(refreshed);
    }

    setPasswordInput("");
    setUnlocked(true);
    await refreshDashboard();
  }

  async function handleOwnerUnlock(e: FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthNotice("");

    if (!firebaseConfigured) {
      setAuthError("Firebase is not configured in this environment.");
      return;
    }

    const cleanEmail = emailInput.trim().toLowerCase();
    if (!cleanEmail || !passwordInput) {
      setAuthError("Enter both Owner ID (Email) and Password.");
      return;
    }

    setAuthBusy(true);
    try {
      let signedUser: User;
      const activeUser = auth.currentUser;
      if (activeUser && activeUser.email?.toLowerCase() === cleanEmail) {
        const cred = EmailAuthProvider.credential(cleanEmail, passwordInput);
        const reauth = await reauthenticateWithCredential(activeUser, cred);
        signedUser = reauth.user;
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, passwordInput);
        signedUser = cred.user;
      }

      await completeOwnerVerification(signedUser);
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleGoogleOwnerUnlock() {
    setAuthError("");
    setAuthNotice("");
    if (!firebaseConfigured) {
      setAuthError("Firebase is not configured in this environment.");
      return;
    }
    setAuthBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const cred = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
      await completeOwnerVerification(cred.user);
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleUnlockCurrentSession() {
    if (!currentUser) return;
    setAuthError("");
    setAuthNotice("");
    setAuthBusy(true);
    try {
      await completeOwnerVerification(currentUser);
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSendVerificationEmail() {
    const user = auth.currentUser;
    if (!user) return;
    setAuthBusy(true);
    setAuthError("");
    try {
      await sendEmailVerification(user);
      setAuthNotice("Verification email sent. Verify your email, then unlock again.");
    } catch (err) {
      setAuthError(friendlyAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveConfig(nextConfig?: AppGlobalConfig) {
    if (!auth.currentUser) return;
    const payload = nextConfig ?? config;
    setSavingConfig(true);
    setStatusBanner("");
    setErrorBanner("");
    try {
      await saveAppGlobalConfig(payload, {
        uid: auth.currentUser.uid,
        email: auth.currentUser.email || configuredOwnerEmail,
      });
      setConfig(payload);
      setStatusBanner("Live app configuration synced to Firebase.");
      await refreshDashboard();
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? `${err.message} (Check that updated firestore.rules and database.rules.json are deployed.)`
          : "Could not save configuration.",
      );
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleUserUpdate(
    targetUid: string,
    patch: Partial<Pick<AdminUserItem, "role" | "suspended" | "proAccess">>,
  ) {
    if (!auth.currentUser) return;
    setErrorBanner("");
    setStatusBanner("");
    try {
      await updateUserAdminControl(targetUid, patch, {
        uid: auth.currentUser.uid,
        email: auth.currentUser.email || configuredOwnerEmail,
      });
      setUsers((prev) => prev.map((u) => (u.uid === targetUid ? { ...u, ...patch } : u)));
      setStatusBanner("User access updated.");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not update user.");
    }
  }

  async function handleDeletePost(postId: string) {
    if (!auth.currentUser) return;
    setErrorBanner("");
    try {
      await deleteCommunityPostAsOwner(postId, {
        uid: auth.currentUser.uid,
        email: auth.currentUser.email || configuredOwnerEmail,
      });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      setConfirmDeleteId(null);
      setStatusBanner("Community post deleted.");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not delete post.");
    }
  }

  async function handleDeleteCommunity(communityId: string) {
    if (!auth.currentUser) return;
    setErrorBanner("");
    try {
      await deleteCommunitySpaceAsOwner(communityId, {
        uid: auth.currentUser.uid,
        email: auth.currentUser.email || configuredOwnerEmail,
      });
      setCommunities((prev) => prev.filter((c) => c.id !== communityId));
      setConfirmDeleteId(null);
      setStatusBanner("Study space removed.");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not remove study space.");
    }
  }

  async function handleReportAction(reportId: string, status: "resolved" | "dismissed") {
    if (!auth.currentUser) return;
    setErrorBanner("");
    try {
      await updateReportStatusAsOwner(reportId, status, {
        uid: auth.currentUser.uid,
        email: auth.currentUser.email || configuredOwnerEmail,
      });
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
      setStatusBanner(`Report marked ${status}.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not update report status.");
    }
  }

  async function handleSendBroadcast(e: FormEvent) {
    e.preventDefault();
    if (!auth.currentUser) return;
    setBroadcastBusy(true);
    setErrorBanner("");
    setStatusBanner("");
    try {
      const updated = await sendGlobalBroadcastAsOwner(config, broadcastTitle, broadcastMessage, {
        uid: auth.currentUser.uid,
        email: auth.currentUser.email || configuredOwnerEmail,
      });
      setConfig(updated);
      setBroadcastTitle("");
      setBroadcastMessage("");
      setStatusBanner("Global student broadcast published.");
      await refreshDashboard();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Could not send broadcast.");
    } finally {
      setBroadcastBusy(false);
    }
  }

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === "online" && !u.isOnline) return false;
      if (userFilter === "suspended" && !u.suspended) return false;
      if (userFilter === "staff" && u.role === "student") return false;
      if (!q) return true;
      return `${u.displayName} ${u.email} ${u.uid} ${u.classLevel} ${u.stream}`.toLowerCase().includes(q);
    });
  }, [users, userSearch, userFilter]);

  const filteredPosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter((p) => `${p.authorName} ${p.tag} ${p.text}`.toLowerCase().includes(q));
  }, [posts, postSearch]);

  const activeFeaturesCount = useMemo(
    () => Object.values(config.features).filter(Boolean).length,
    [config.features],
  );
  const openReportsCount = useMemo(() => reports.filter((r) => r.status === "open").length, [reports]);
  const onlineUsersCount = useMemo(() => users.filter((u) => u.isOnline).length, [users]);

  if (!unlocked) {
    return (
      <section className="panel" aria-label="Owner Admin Console Sign In">
        <div className="panel-head">
          <div>
            <p className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <LakshyaIcon name="shield" size={13} /> OWNER CONTROL CENTER
            </p>
            <h2>Sign in with Owner ID & Password</h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              Restricted solely to the application owner via Firebase Authentication and Firebase Security Rules.
            </p>
          </div>
          <span className="tag">
            <LakshyaIcon name="lock" size={12} /> Locked
          </span>
        </div>

        {!firebaseConfigured && (
          <div className="notice-card" style={{ marginBottom: 16 }}>
            <div>
              <strong>Firebase environment variables are not connected here yet.</strong>
              <p>
                Add your <code>NEXT_PUBLIC_FIREBASE_*</code> keys (and optionally <code>NEXT_PUBLIC_OWNER_EMAIL</code>) to
                connect live Owner authentication and cloud controls.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleOwnerUnlock} style={{ maxWidth: 460 }}>
          <label className="lk-field">
            <span>Owner ID (Firebase Email)</span>
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder={configuredOwnerEmail}
              autoComplete="username"
              required
              maxLength={254}
            />
          </label>

          <label className="lk-field">
            <span>Password</span>
            <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
              <input
                type={showPassword ? "text" : "password"}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter your Firebase owner password"
                autoComplete="current-password"
                required
                minLength={6}
                maxLength={128}
                style={{ paddingRight: 44 }}
              />
              <button
                type="button"
                className="secondary"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                style={{ position: "absolute", right: 6, padding: "6px 8px", minHeight: 30 }}
              >
                <LakshyaIcon name={showPassword ? "eye-off" : "eye"} size={14} />
              </button>
            </div>
          </label>

          {authError && (
            <div className="practice-error" role="alert">
              {authError}
            </div>
          )}

          {authNotice && (
            <div className="notice-card" role="status">
              <span>{authNotice}</span>
            </div>
          )}

          {verification && !verification.isOwner && verification.email === configuredOwnerEmail && !verification.emailVerified && (
            <div className="notice-card" style={{ marginBottom: 12 }}>
              <div>
                <strong>Email verification required</strong>
                <p>Verify {verification.email} in Firebase Auth or add UID <code>{verification.uid}</code> under <code>admins</code> in Firebase.</p>
              </div>
              <button type="button" className="secondary" onClick={handleSendVerificationEmail} disabled={authBusy}>
                Send verification email
              </button>
            </div>
          )}

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
            <button type="submit" className="primary" disabled={authBusy || !firebaseConfigured}>
              <LakshyaIcon name="shield" size={15} />
              {authBusy ? "Verifying Owner..." : "Unlock with ID & Password"}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={handleGoogleOwnerUnlock}
              disabled={authBusy || !firebaseConfigured}
            >
              <GoogleMark size={15} /> Continue with Google (Owner)
            </button>
            {currentUser?.email?.toLowerCase() === configuredOwnerEmail && (
              <button
                type="button"
                className="secondary"
                onClick={handleUnlockCurrentSession}
                disabled={authBusy || !firebaseConfigured}
              >
                <LakshyaIcon name="check" size={14} /> Verify Current Session
              </button>
            )}
          </div>
        </form>
      </section>
    );
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <section className="panel">
        <div className="panel-head" style={{ marginBottom: 12 }}>
          <div>
            <p className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <LakshyaIcon name="shield" size={13} /> OWNER CONSOLE ACTIVE
            </p>
            <h2 style={{ margin: 0 }}>Lakshya App Control Center</h2>
            <p className="muted" style={{ margin: "4px 0 0" }}>
              Signed in as <strong>{verification?.email || configuredOwnerEmail}</strong> · UID{" "}
              <code>{verification?.uid}</code>
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="secondary" onClick={() => void refreshDashboard()} disabled={loadingData}>
              <LakshyaIcon name="refresh" size={14} /> {loadingData ? "Syncing..." : "Sync Firebase"}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setUnlocked(false);
                setPasswordInput("");
              }}
            >
              <LakshyaIcon name="lock" size={14} /> Lock Panel
            </button>
          </div>
        </div>

        <div className="lk-tabs" style={{ marginBottom: 0 }}>
          {([
            ["overview", "activity", "Overview"],
            ["controls", "sliders", "App Controls"],
            ["users", "users", `Users (${users.length})`],
            ["moderation", "shield", `Moderation (${posts.length + openReportsCount})`],
            ["broadcast", "bell", "Broadcast & Logs"],
            ["rules", "lock", "Firebase Rules"],
          ] as const).map(([id, icon, label]) => (
            <button
              key={id}
              type="button"
              className={section === id ? "lk-tab active" : "lk-tab"}
              onClick={() => setSection(id)}
            >
              <LakshyaIcon name={icon} size={14} /> {label}
            </button>
          ))}
        </div>
      </section>

      {statusBanner && (
        <div className="notice-card" role="status">
          <span>{statusBanner}</span>
          <button type="button" className="secondary" onClick={() => setStatusBanner("")}>
            Dismiss
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="practice-error" role="alert">
          {errorBanner}
        </div>
      )}

      {warnings.length > 0 && (
        <section className="notice-card" role="status">
          <div>
            <strong>Firebase Rules Notice</strong>
            {warnings.map((w) => (
              <p key={w}>{w}</p>
            ))}
          </div>
          <button type="button" className="secondary" onClick={() => setSection("rules")}>
            View Rules Guide
          </button>
        </section>
      )}

      {section === "overview" && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <p>Registered Users</p>
              <strong>{users.length}</strong>
              <small>{onlineUsersCount} online right now</small>
            </div>
            <div className="stat-card">
              <p>Active Modules</p>
              <strong>
                {activeFeaturesCount} / {FEATURE_META.length}
              </strong>
              <small>{config.maintenanceMode ? "Maintenance mode ON" : "App live for students"}</small>
            </div>
            <div className="stat-card">
              <p>Community</p>
              <strong>{posts.length} posts</strong>
              <small>{communities.length} study spaces</small>
            </div>
            <div className="stat-card">
              <p>Safety Queue</p>
              <strong>{openReportsCount} open</strong>
              <small>{reports.length} total reports</small>
            </div>
          </div>

          <section className="panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">QUICK SWITCHES</p>
                <h2>Instant App Controls</h2>
              </div>
              <button
                type="button"
                className="primary"
                onClick={() => void handleSaveConfig()}
                disabled={savingConfig}
              >
                <LakshyaIcon name="save" size={14} /> {savingConfig ? "Saving..." : "Save changes"}
              </button>
            </div>

            <div style={{ display: "grid", gap: 10 }}>
              <AdminToggleRow
                title="Maintenance Mode"
                description="Temporarily locks the student app behind a maintenance screen while keeping Owner Console open."
                enabled={config.maintenanceMode}
                onToggle={() => {
                  const next = { ...config, maintenanceMode: !config.maintenanceMode };
                  setConfig(next);
                  void handleSaveConfig(next);
                }}
              />
              <AdminToggleRow
                title="Allow Guest Browsing"
                description="Lets visitors browse Lakshya without signing in first."
                enabled={config.allowGuestMode}
                onToggle={() => {
                  const next = { ...config, allowGuestMode: !config.allowGuestMode };
                  setConfig(next);
                  void handleSaveConfig(next);
                }}
              />
              <AdminToggleRow
                title="Allow New Registrations"
                description="Enable or pause new student account sign-ups."
                enabled={config.allowSignups}
                onToggle={() => {
                  const next = { ...config, allowSignups: !config.allowSignups };
                  setConfig(next);
                  void handleSaveConfig(next);
                }}
              />
            </div>
          </section>
        </>
      )}

      {section === "controls" && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">GLOBAL APP SETTINGS</p>
              <h2>Features, Announcements & Access</h2>
            </div>
            <button type="button" className="primary" onClick={() => void handleSaveConfig()} disabled={savingConfig}>
              <LakshyaIcon name="save" size={14} /> {savingConfig ? "Publishing..." : "Publish to Firebase"}
            </button>
          </div>

          <div style={{ display: "grid", gap: 16 }}>
            <div className="person-card" style={{ flexDirection: "column", alignItems: "stretch", gap: 12 }}>
              <strong>Maintenance & Access Policy</strong>
              <label className="lk-field" style={{ marginBottom: 0 }}>
                <span>Maintenance Message</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={config.maintenanceMessage}
                  onChange={(e) => setConfig((c) => ({ ...c, maintenanceMessage: e.target.value }))}
                />
              </label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                <AdminToggleRow
                  title="Maintenance Mode"
                  description="Show maintenance gate to students"
                  enabled={config.maintenanceMode}
                  onToggle={() => setConfig((c) => ({ ...c, maintenanceMode: !c.maintenanceMode }))}
                />
                <AdminToggleRow
                  title="Guest Access"
                  description="Allow guest mode on sign-in"
                  enabled={config.allowGuestMode}
                  onToggle={() => setConfig((c) => ({ ...c, allowGuestMode: !c.allowGuestMode }))}
                />
                <AdminToggleRow
                  title="New Student Signups"
                  description="Allow creating new accounts"
                  enabled={config.allowSignups}
                  onToggle={() => setConfig((c) => ({ ...c, allowSignups: !c.allowSignups }))}
                />
                <AdminToggleRow
                  title="Pro Early Access"
                  description="Keep early access waitlist open"
                  enabled={config.proEarlyAccessOpen}
                  onToggle={() => setConfig((c) => ({ ...c, proEarlyAccessOpen: !c.proEarlyAccessOpen }))}
                />
              </div>
              <label className="lk-field" style={{ marginBottom: 0 }}>
                <span>Pro Page Headline</span>
                <input
                  maxLength={160}
                  value={config.proHeadline}
                  onChange={(e) => setConfig((c) => ({ ...c, proHeadline: e.target.value }))}
                />
              </label>
            </div>

            <div className="person-card" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <strong>Top Global Announcement Banner</strong>
                <button
                  type="button"
                  className={config.announcementEnabled ? "primary" : "secondary"}
                  onClick={() => setConfig((c) => ({ ...c, announcementEnabled: !c.announcementEnabled }))}
                >
                  {config.announcementEnabled ? "Banner Active" : "Banner Off"}
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
                <label className="lk-field" style={{ marginBottom: 0 }}>
                  <span>Banner Title</span>
                  <input
                    maxLength={120}
                    placeholder="e.g. JEE Mock Sprint Live"
                    value={config.announcementTitle}
                    onChange={(e) => setConfig((c) => ({ ...c, announcementTitle: e.target.value }))}
                  />
                </label>
                <label className="lk-field" style={{ marginBottom: 0 }}>
                  <span>Banner Style</span>
                  <select
                    value={config.announcementTone}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        announcementTone: e.target.value as "info" | "success" | "warning",
                      }))
                    }
                  >
                    <option value="info">Info</option>
                    <option value="success">Success</option>
                    <option value="warning">Important Alert</option>
                  </select>
                </label>
              </div>
              <label className="lk-field" style={{ marginBottom: 0 }}>
                <span>Banner Text</span>
                <input
                  maxLength={400}
                  placeholder="Short notice shown across the top of the app"
                  value={config.announcementText}
                  onChange={(e) => setConfig((c) => ({ ...c, announcementText: e.target.value }))}
                />
              </label>
              <label className="lk-field" style={{ marginBottom: 0 }}>
                <span>Optional Action Route (e.g. /practice)</span>
                <input
                  maxLength={200}
                  placeholder="/practice"
                  value={config.announcementLink}
                  onChange={(e) => setConfig((c) => ({ ...c, announcementLink: e.target.value }))}
                />
              </label>
            </div>

            <div>
              <h3 style={{ margin: "4px 0 10px" }}>Module Controls (Enable / Disable Any Feature Live)</h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 10 }}>
                {FEATURE_META.map((item) => (
                  <AdminToggleRow
                    key={item.key}
                    icon={item.icon}
                    title={item.label}
                    description={item.desc}
                    enabled={config.features[item.key]}
                    onToggle={() =>
                      setConfig((c) => ({
                        ...c,
                        features: { ...c.features, [item.key]: !c.features[item.key] },
                      }))
                    }
                  />
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {section === "users" && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">STUDENT & ROLE MANAGEMENT</p>
              <h2>Users Directory</h2>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {(["all", "online", "suspended", "staff"] as const).map((filterKey) => (
                <button
                  key={filterKey}
                  type="button"
                  className={userFilter === filterKey ? "lk-tab active" : "lk-tab"}
                  onClick={() => setUserFilter(filterKey)}
                >
                  {filterKey === "all"
                    ? "All"
                    : filterKey === "online"
                      ? "Online"
                      : filterKey === "suspended"
                        ? "Suspended"
                        : "Admins & Mods"}
                </button>
              ))}
            </div>
          </div>

          <label className="lk-field">
            <span>Search Users</span>
            <input
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search by student name, email, UID, or class..."
            />
          </label>

          {filteredUsers.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">
                <LakshyaIcon name="users" size={20} />
              </div>
              <div>
                <h3>No matching users</h3>
                <p className="muted">Try clearing your search or syncing Firebase again.</p>
              </div>
            </div>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {filteredUsers.map((u) => {
                const isSelf = u.uid === auth.currentUser?.uid;
                return (
                  <div key={u.uid} className="person-card" style={{ flexWrap: "wrap" }}>
                    <div className="person-info">
                      <div className="avatar">{(u.displayName[0] || "S").toUpperCase()}</div>
                      <div>
                        <strong>
                          {u.displayName}{" "}
                          {u.isOnline && <span className="tag active-tag">Online</span>}{" "}
                          {u.suspended && <span className="tag">Suspended</span>}{" "}
                          {u.proAccess && <span className="tag">Pro</span>}
                        </strong>
                        <small>
                          {u.email || "No email"} · {u.classLevel} · {u.stream} · Streak {u.streak}d
                        </small>
                        <small>UID: {u.uid}</small>
                      </div>
                    </div>

                    <div className="person-actions" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <select
                        aria-label={`Role for ${u.displayName}`}
                        value={u.role}
                        disabled={isSelf}
                        onChange={(e) =>
                          void handleUserUpdate(u.uid, {
                            role: e.target.value as "student" | "moderator" | "admin",
                          })
                        }
                        style={{ padding: "7px 10px", borderRadius: 10, fontSize: 12 }}
                      >
                        <option value="student">Student</option>
                        <option value="moderator">Moderator</option>
                        <option value="admin">Admin</option>
                      </select>

                      <button
                        type="button"
                        className={u.proAccess ? "primary" : "secondary"}
                        onClick={() => void handleUserUpdate(u.uid, { proAccess: !u.proAccess })}
                      >
                        <LakshyaIcon name="crown" size={13} /> {u.proAccess ? "Pro On" : "Grant Pro"}
                      </button>

                      {!isSelf && (
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => void handleUserUpdate(u.uid, { suspended: !u.suspended })}
                        >
                          <LakshyaIcon name={u.suspended ? "check" : "lock"} size={13} />
                          {u.suspended ? "Restore" : "Suspend"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {section === "moderation" && (
        <div style={{ display: "grid", gap: 16 }}>
          <section className="panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">SAFETY REPORTS</p>
                <h2>Reported Content Queue</h2>
              </div>
            </div>
            {reports.length === 0 ? (
              <p className="muted">No reports in the queue right now.</p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {reports.map((r) => (
                  <div key={r.id} className="person-card" style={{ flexWrap: "wrap" }}>
                    <div className="person-info">
                      <div className="avatar">
                        <LakshyaIcon name="alert" size={16} />
                      </div>
                      <div>
                        <strong>
                          {r.reason} <span className="tag">{r.status}</span>
                        </strong>
                        <small>
                          Target: {r.targetType} ({r.targetId}) · Reporter: {r.reporterId}
                        </small>
                        {r.details && <small>{r.details}</small>}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button
                        type="button"
                        className="primary"
                        disabled={r.status === "resolved"}
                        onClick={() => void handleReportAction(r.id, "resolved")}
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        disabled={r.status === "dismissed"}
                        onClick={() => void handleReportAction(r.id, "dismissed")}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">COMMUNITY FEED MODERATION</p>
                <h2>Live Posts ({posts.length})</h2>
              </div>
            </div>

            <label className="lk-field">
              <span>Filter Posts</span>
              <input
                value={postSearch}
                onChange={(e) => setPostSearch(e.target.value)}
                placeholder="Search posts by author, tag, or text..."
              />
            </label>

            {filteredPosts.length === 0 ? (
              <p className="muted">No community posts match your filter.</p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {filteredPosts.slice(0, 40).map((post) => (
                  <div key={post.id} className="person-card" style={{ flexWrap: "wrap" }}>
                    <div className="person-info">
                      <div className="avatar">{(post.authorName[0] || "P").toUpperCase()}</div>
                      <div>
                        <strong>
                          {post.authorName} <span className="tag">{post.tag}</span>
                        </strong>
                        <small style={{ whiteSpace: "normal" }}>{post.text || "(Media post)"}</small>
                        <small>
                          {post.likes} likes · {post.commentsCount} comments · ID: {post.id}
                        </small>
                      </div>
                    </div>
                    <div>
                      {confirmDeleteId === `post:${post.id}` ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          <button type="button" className="primary" onClick={() => void handleDeletePost(post.id)}>
                            Confirm Delete
                          </button>
                          <button type="button" className="secondary" onClick={() => setConfirmDeleteId(null)}>
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => setConfirmDeleteId(`post:${post.id}`)}
                        >
                          <LakshyaIcon name="trash" size={14} /> Delete Post
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">STUDY SPACES</p>
                <h2>Communities ({communities.length})</h2>
              </div>
            </div>
            {communities.length === 0 ? (
              <p className="muted">No study spaces created yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {communities.map((c) => (
                  <div key={c.id} className="person-card" style={{ flexWrap: "wrap" }}>
                    <div className="person-info">
                      <div className="avatar">
                        <LakshyaIcon name="groups" size={16} />
                      </div>
                      <div>
                        <strong>
                          {c.name} <span className="tag">{c.category}</span>
                        </strong>
                        <small>
                          {c.memberCount} members · Owner UID: {c.ownerId || "Unknown"}
                        </small>
                      </div>
                    </div>
                    {confirmDeleteId === `comm:${c.id}` ? (
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="primary" onClick={() => void handleDeleteCommunity(c.id)}>
                          Confirm Remove
                        </button>
                        <button type="button" className="secondary" onClick={() => setConfirmDeleteId(null)}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => setConfirmDeleteId(`comm:${c.id}`)}
                      >
                        <LakshyaIcon name="trash" size={14} /> Remove Space
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {section === "broadcast" && (
        <div style={{ display: "grid", gap: 16 }}>
          <section className="panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">STUDENT NOTIFICATIONS</p>
                <h2>Broadcast to All Students</h2>
                <p className="muted" style={{ margin: "4px 0 0" }}>
                  Publishes a live notice inside every student&apos;s Notifications feed.
                </p>
              </div>
            </div>

            <form onSubmit={handleSendBroadcast}>
              <label className="lk-field">
                <span>Broadcast Title</span>
                <input
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder="e.g. Weekend JEE All-India Revision Test"
                  maxLength={140}
                  required
                />
              </label>
              <label className="lk-field">
                <span>Message</span>
                <textarea
                  rows={3}
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  placeholder="Write the message students will see in Notifications..."
                  maxLength={600}
                  required
                />
              </label>
              <button type="submit" className="primary" disabled={broadcastBusy}>
                <LakshyaIcon name="send" size={14} /> {broadcastBusy ? "Sending..." : "Publish Broadcast"}
              </button>
            </form>

            {config.broadcastTitle && (
              <div className="notice-card" style={{ marginTop: 14 }}>
                <div>
                  <strong>Active Broadcast: {config.broadcastTitle}</strong>
                  <p>{config.broadcastMessage}</p>
                </div>
                <span className="tag">Live</span>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <p className="eyebrow">AUDIT TRAIL</p>
                <h2>Recent Owner Actions</h2>
              </div>
            </div>
            {logs.length === 0 ? (
              <p className="muted">No audit logs recorded yet.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {logs.map((log) => (
                  <div key={log.id} className="person-card">
                    <div className="person-info">
                      <div className="avatar">
                        <LakshyaIcon name="activity" size={15} />
                      </div>
                      <div>
                        <strong>
                          {log.action} <span className="tag">{log.target}</span>
                        </strong>
                        <small>{log.details}</small>
                        <small>
                          {log.actorEmail} · {log.createdAt ? new Date(log.createdAt).toLocaleString("en-IN") : ""}
                        </small>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {section === "rules" && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">FIREBASE CONNECTION & SECURITY RULES</p>
              <h2>Owner Rules Setup Guide</h2>
            </div>
          </div>

          <div style={{ display: "grid", gap: 12 }}>
            <div className="person-card" style={{ flexWrap: "wrap" }}>
              <div className="person-info">
                <div className="avatar">
                  <LakshyaIcon name="shield" size={16} />
                </div>
                <div>
                  <strong>Live Verification Status</strong>
                  <small>
                    Owner Email: {verification?.email} ({verification?.emailVerified ? "Verified" : "Unverified"})
                  </small>
                  <small>
                    Project: <code>{firebaseProjectId || "unconfigured"}</code> · Database: <code>{firestoreDatabaseId}</code>
                  </small>
                  <small>
                    Firestore Probe: {firestoreHealthy === null ? "Unknown" : firestoreHealthy ? "Connected" : "Offline"} ·
                    Firestore Admin Record: {verification?.hasFirestoreAdminDoc ? "Present" : "Pending"}
                  </small>
                </div>
              </div>
              <button
                type="button"
                className="secondary"
                onClick={async () => {
                  if (!auth.currentUser) return;
                  await bootstrapOwnerAdminRecords(auth.currentUser);
                  const nextCheck = await verifyOwnerAccess(auth.currentUser);
                  setVerification(nextCheck);
                  setStatusBanner("Synced admins/{uid} record in Firestore.");
                }}
              >
                <LakshyaIcon name="refresh" size={14} /> Sync Owner Record
              </button>
            </div>

            <div className="person-card" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
              <strong>1. Sign-In Providers (Google & Email/Password)</strong>
              <small>
                Google Sign-In is enabled automatically for <code>{configuredOwnerEmail}</code>. If you want Email + Password
                unlock on the same account, enable the Email/Password provider in Firebase Console (Authentication &gt; Sign-in method).
              </small>
              <strong>2. Firestore Security Rules Deployed</strong>
              <small>
                Updated <code>firestore.rules</code> protects <code>appConfig/global</code>, <code>reports</code>, user roles/suspensions,
                community moderation, and <code>adminLogs</code> behind <code>isOwner()</code>.
              </small>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function AdminToggleRow({
  icon,
  title,
  description,
  enabled,
  onToggle,
}: {
  icon?: string;
  title: string;
  description: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="person-card" style={{ gap: 12 }}>
      <div className="person-info">
        {icon && (
          <div className="avatar" style={{ width: 34, height: 34, minWidth: 34 }}>
            <LakshyaIcon name={icon} size={15} />
          </div>
        )}
        <div>
          <strong>{title}</strong>
          <small style={{ whiteSpace: "normal" }}>{description}</small>
        </div>
      </div>
      <button
        type="button"
        className={enabled ? "primary" : "secondary"}
        aria-pressed={enabled}
        onClick={onToggle}
        style={{ minWidth: 82 }}
      >
        {enabled ? "Active" : "Off"}
      </button>
    </div>
  );
}
