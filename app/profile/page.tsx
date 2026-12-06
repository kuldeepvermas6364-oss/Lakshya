"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";

type ProfileMeta = {
  displayName: string;
  classLevel: string;
  stream: string;
  examGoal: string;
  bio: string;
  dailyGoalMinutes: number;
};

type ProfileStats = {
  streak: number;
  studyMinutes: number;
  questionsSolved: number;
  chaptersCompleted: number;
  postsCount: number;
};

const GUEST_PROFILE_KEY = "lakshya_guest_profile_v1";

const defaultMeta: ProfileMeta = {
  displayName: "Lakshya Student",
  classLevel: "Class 12",
  stream: "PCM",
  examGoal: "JEE & Boards",
  bio: "Consistent daily study, concept mastery, and focused practice.",
  dailyGoalMinutes: 180,
};

function readGuestMeta(): ProfileMeta {
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY);
    if (!raw) return defaultMeta;
    const parsed = JSON.parse(raw) as Partial<ProfileMeta>;
    return { ...defaultMeta, ...parsed };
  } catch {
    return defaultMeta;
  }
}

function formatDuration(minutes: number) {
  const safe = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export default function ProfilePage() {
  const [viewerUid, setViewerUid] = useState<string | null>(null);
  const [targetUid, setTargetUid] = useState<string | null>(null);
  const [meta, setMeta] = useState<ProfileMeta>(defaultMeta);
  const [stats, setStats] = useState<ProfileStats>({
    streak: 0,
    studyMinutes: 0,
    questionsSolved: 0,
    chaptersCompleted: 0,
    postsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileMeta>(defaultMeta);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [email, setEmail] = useState("");

  const isOwnProfile = !targetUid || targetUid === viewerUid;

  useEffect(() => {
    const paramUid = new URLSearchParams(window.location.search).get("uid");
    if (paramUid) setTargetUid(paramUid);

    let active = true;
    let stopAuth = () => {};
    (async () => {
      try {
        const [{ auth }, { onAuthStateChanged }] = await Promise.all([import("@/lib/firebase"), import("firebase/auth")]);
        if (!active) return;
        stopAuth = onAuthStateChanged(
          auth,
          (user) => {
            if (!active) return;
            setViewerUid(user?.uid ?? null);
            setEmail(user?.email ?? "");
            if (!paramUid && user?.displayName) {
              setMeta((prev) => ({ ...prev, displayName: user.displayName || prev.displayName }));
            }
            if (!user && !paramUid) {
              const guest = readGuestMeta();
              setMeta(guest);
              setForm(guest);
              setLoading(false);
            }
          },
          () => {
            if (active) setLoading(false);
          },
        );
      } catch {
        if (active) {
          const guest = readGuestMeta();
          setMeta(guest);
          setForm(guest);
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
      stopAuth();
    };
  }, []);

  const effectiveUid = targetUid || viewerUid;

  useEffect(() => {
    if (!effectiveUid) return;
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const [{ auth, db, realtimeDb }, { get, ref }, { collection, doc, getDoc, getDocs, query, where }] =
          await Promise.all([
            import("@/lib/firebase"),
            import("firebase/database"),
            import("firebase/firestore"),
          ]);

        const [rtdbSnap, fsUserSnap, fsPostsSnap] = await Promise.all([
          get(ref(realtimeDb, `users/${effectiveUid}`)).catch(() => null),
          getDoc(doc(db, "users", effectiveUid)).catch(() => null),
          getDocs(query(collection(db, "posts"), where("authorId", "==", effectiveUid))).catch(() => null),
        ]);
        if (!active) return;

        const rtdbVal = (rtdbSnap?.exists() ? rtdbSnap.val() : {}) as Record<string, unknown>;
        const fsVal = (fsUserSnap?.exists() ? fsUserSnap.data() : {}) as Record<string, unknown>;

        const displayName = String(
          rtdbVal.displayName ||
            fsVal.displayName ||
            (effectiveUid === auth.currentUser?.uid ? auth.currentUser?.displayName : "") ||
            "Lakshya Student",
        );

        const nextMeta: ProfileMeta = {
          displayName,
          classLevel: String(rtdbVal.classLevel || fsVal.classLevel || "Class 12"),
          stream: String(rtdbVal.stream || fsVal.stream || "PCM"),
          examGoal: String(rtdbVal.examGoal || fsVal.examGoal || "JEE & Boards"),
          bio: String(rtdbVal.bio || fsVal.bio || defaultMeta.bio),
          dailyGoalMinutes: Number(
            (rtdbVal.stats as { dailyGoalMinutes?: number } | undefined)?.dailyGoalMinutes ||
              rtdbVal.dailyGoalMinutes ||
              180,
          ),
        };
        setMeta(nextMeta);
        setForm(nextMeta);

        const sessions = (rtdbVal.studySessions as Record<string, { minutes?: number }> | undefined) || {};
        const totalMinutes = Object.values(sessions).reduce((acc, s) => acc + Math.max(0, Number(s?.minutes) || 0), 0);
        const attempts = (rtdbVal.practiceAttempts as Record<string, unknown> | undefined) || {};
        const chapters = (rtdbVal.chapterProgress as Record<string, { progress?: number }> | undefined) || {};
        const chaptersCompleted = Object.values(chapters).filter((c) => Number(c?.progress ?? c) >= 100).length;
        const statsObj = (rtdbVal.stats as { currentStreak?: number; studySecondsToday?: number } | undefined) || {};

        setStats({
          streak: Number(statsObj.currentStreak ?? 0),
          studyMinutes: totalMinutes || Math.round(Number(statsObj.studySecondsToday ?? 0) / 60),
          questionsSolved: Object.keys(attempts).length,
          chaptersCompleted,
          postsCount: fsPostsSnap ? fsPostsSnap.size : 0,
        });
      } catch {
        // leave defaults on permission or offline error
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [effectiveUid]);

  const avatarInitial = useMemo(
    () => (meta.displayName.trim()[0] || "L").toUpperCase(),
    [meta.displayName],
  );

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (!form.displayName.trim()) return;
    setSaving(true);
    setStatusMessage("");
    const cleaned: ProfileMeta = {
      displayName: form.displayName.trim(),
      classLevel: form.classLevel.trim() || "Class 12",
      stream: form.stream.trim() || "PCM",
      examGoal: form.examGoal.trim() || "Boards & Competitive",
      bio: form.bio.trim() || defaultMeta.bio,
      dailyGoalMinutes: Math.max(30, Math.min(720, Number(form.dailyGoalMinutes) || 180)),
    };

    try {
      if (viewerUid) {
        const [{ auth, db }, { updateProfile }, { doc, setDoc }, { updateStudyProfile }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/auth"),
          import("firebase/firestore"),
          import("@/lib/study-storage"),
        ]);
        if (auth.currentUser) {
          await updateProfile(auth.currentUser, { displayName: cleaned.displayName }).catch(() => null);
        }
        await Promise.all([
          updateStudyProfile(viewerUid, {
            displayName: cleaned.displayName,
            classLevel: cleaned.classLevel,
            stream: cleaned.stream,
            examGoal: cleaned.examGoal,
            bio: cleaned.bio,
            dailyGoalMinutes: cleaned.dailyGoalMinutes,
          }),
          setDoc(
            doc(db, "users", viewerUid),
            {
              displayName: cleaned.displayName,
              classLevel: cleaned.classLevel,
              stream: cleaned.stream,
              examGoal: cleaned.examGoal,
              bio: cleaned.bio,
              updatedAt: Date.now(),
            },
            { merge: true },
          ).catch(() => null),
        ]);
      } else {
        localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(cleaned));
      }
      setMeta(cleaned);
      setEditing(false);
      setStatusMessage("Profile updated.");
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">{isOwnProfile ? "YOUR PROFILE" : "STUDENT PROFILE"}</p>
          <h1>{meta.displayName}</h1>
          <p className="muted">
            {meta.classLevel} · {meta.stream} · {meta.examGoal}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {!isOwnProfile && effectiveUid ? (
            <Link className="primary" href={`/messages?uid=${encodeURIComponent(effectiveUid)}`}>
              <LakshyaIcon name="message" size={15} /> Message
            </Link>
          ) : (
            <button
              className="primary"
              onClick={() => {
                setForm(meta);
                setEditing(true);
              }}
            >
              <LakshyaIcon name="edit" size={15} /> Edit profile
            </button>
          )}
          <Link className="secondary" href="/settings">
            <LakshyaIcon name="settings" size={15} /> Settings
          </Link>
        </div>
      </div>

      {!viewerUid && isOwnProfile && !loading && (
        <section className="notice-card">
          <div>
            <strong>You are viewing a local guest profile.</strong>
            <p>Sign in to sync your study streak, practice count, and community posts across devices.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}

      {statusMessage && (
        <div className="notice-card" style={{ marginBottom: 14 }}>
          <span>{statusMessage}</span>
          <button className="secondary" onClick={() => setStatusMessage("")}>
            Dismiss
          </button>
        </div>
      )}

      <section className="panel">
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div className="avatar large">{avatarInitial}</div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 style={{ margin: 0 }}>{loading ? "Loading profile..." : meta.displayName}</h2>
            <p className="muted" style={{ margin: "4px 0 6px" }}>
              {meta.bio}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className="tag">{meta.classLevel}</span>
              <span className="tag">{meta.stream}</span>
              <span className="tag">{meta.examGoal}</span>
              {email && isOwnProfile && <span className="tag">{email}</span>}
            </div>
          </div>
        </div>

        <div className="stats-grid" style={{ marginTop: 22 }}>
          <div className="stat-card">
            <p>Study streak</p>
            <strong>{stats.streak} days</strong>
            <small>Daily consistency</small>
          </div>
          <div className="stat-card">
            <p>Study time</p>
            <strong>{formatDuration(stats.studyMinutes)}</strong>
            <small>Daily target: {meta.dailyGoalMinutes}m</small>
          </div>
          <div className="stat-card">
            <p>Questions solved</p>
            <strong>{stats.questionsSolved}</strong>
            <small>{stats.chaptersCompleted} chapters completed</small>
          </div>
          <div className="stat-card">
            <p>Community</p>
            <strong>{stats.postsCount} posts</strong>
            <small>Shared discussions</small>
          </div>
        </div>
      </section>

      <div className="section-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">NEXT ACTIONS</p>
              <h2>Study workspace</h2>
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="secondary" href="/analytics">
              <LakshyaIcon name="chart" size={15} /> View analytics
            </Link>
            <Link className="secondary" href="/achievements">
              <LakshyaIcon name="trophy" size={15} /> Milestones
            </Link>
            <Link className="secondary" href="/goals">
              <LakshyaIcon name="target" size={15} /> Manage goals
            </Link>
          </div>
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <p className="eyebrow">SOCIAL</p>
              <h2>Study network</h2>
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="secondary" href="/friends">
              <LakshyaIcon name="users" size={15} /> Friends
            </Link>
            <Link className="secondary" href="/groups">
              <LakshyaIcon name="groups" size={15} /> Study groups
            </Link>
            <Link className="secondary" href="/community">
              <LakshyaIcon name="comment" size={15} /> Community feed
            </Link>
          </div>
        </section>
      </div>

      {editing && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit profile">
          <form className="modal-card" onSubmit={saveProfile}>
            <div className="panel-head">
              <div>
                <p className="eyebrow">UPDATE IDENTITY</p>
                <h2>Edit profile</h2>
              </div>
              <button type="button" className="secondary" onClick={() => setEditing(false)}>
                <LakshyaIcon name="close" size={15} />
              </button>
            </div>
            <label className="lk-field">
              <span>Full Name</span>
              <input
                value={form.displayName}
                onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                required
              />
            </label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label className="lk-field">
                <span>Class</span>
                <select value={form.classLevel} onChange={(e) => setForm((f) => ({ ...f, classLevel: e.target.value }))}>
                  <option>Class 11</option>
                  <option>Class 12</option>
                  <option>Dropper / Repeat</option>
                  <option>Undergraduate</option>
                </select>
              </label>
              <label className="lk-field">
                <span>Stream</span>
                <select value={form.stream} onChange={(e) => setForm((f) => ({ ...f, stream: e.target.value }))}>
                  <option>PCM</option>
                  <option>PCB</option>
                  <option>Commerce</option>
                  <option>Humanities</option>
                </select>
              </label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 10 }}>
              <label className="lk-field">
                <span>Target Exam</span>
                <input
                  value={form.examGoal}
                  onChange={(e) => setForm((f) => ({ ...f, examGoal: e.target.value }))}
                  placeholder="e.g. JEE Main & Class 12 Boards"
                />
              </label>
              <label className="lk-field">
                <span>Daily Goal (minutes)</span>
                <input
                  type="number"
                  min={30}
                  max={720}
                  value={form.dailyGoalMinutes}
                  onChange={(e) => setForm((f) => ({ ...f, dailyGoalMinutes: Number(e.target.value) }))}
                />
              </label>
            </div>
            <label className="lk-field">
              <span>Study Bio</span>
              <textarea
                rows={3}
                value={form.bio}
                onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
              />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
              <button type="button" className="secondary" onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button type="submit" className="primary" disabled={saving}>
                <LakshyaIcon name="save" size={14} /> {saving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
