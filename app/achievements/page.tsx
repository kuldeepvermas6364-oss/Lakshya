"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";

type LiveCounts = {
  streak: number;
  questionsSolved: number;
  chaptersCompleted: number;
  goalsCount: number;
  notesCount: number;
  focusMinutes: number;
};

export default function AchievementsPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState<LiveCounts>({
    streak: 0,
    questionsSolved: 0,
    chaptersCompleted: 0,
    goalsCount: 0,
    notesCount: 0,
    focusMinutes: 0,
  });

  useEffect(() => {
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
            setUid(user?.uid ?? null);
            if (!user) {
              // Read guest progress from localStorage if available
              try {
                const guestGoals = JSON.parse(localStorage.getItem("lakshya_guest_goals_v1") || "[]");
                const guestNotes = JSON.parse(localStorage.getItem("lakshya_guest_notes_v1") || "[]");
                const guestFocus = JSON.parse(localStorage.getItem("lakshya_guest_focus_v1") || "[]");
                const mins = Array.isArray(guestFocus)
                  ? guestFocus.reduce((acc: number, s: { minutes?: number }) => acc + Number(s?.minutes || 0), 0)
                  : 0;
                setCounts({
                  streak: 0,
                  questionsSolved: 0,
                  chaptersCompleted: 0,
                  goalsCount: Array.isArray(guestGoals) ? guestGoals.length : 0,
                  notesCount: Array.isArray(guestNotes) ? guestNotes.length : 0,
                  focusMinutes: mins,
                });
              } catch {
                // ignore
              }
              setLoading(false);
            }
          },
          () => {
            if (active) setLoading(false);
          },
        );
      } catch {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      stopAuth();
    };
  }, []);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const [{ db }, { collection, doc, getDoc, getDocs, limit, query }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/firestore"),
        ]);
        const [userSnap, attemptsSnap, chaptersSnap, goalsSnap, notesSnap, sessionsSnap] = await Promise.all([
          getDoc(doc(db, "users", uid)),
          getDocs(query(collection(db, "users", uid, "practiceAttempts"), limit(300))),
          getDocs(query(collection(db, "users", uid, "chapterProgress"), limit(200))),
          getDocs(query(collection(db, "users", uid, "goals"), limit(100))),
          getDocs(query(collection(db, "users", uid, "notes"), limit(200))),
          getDocs(query(collection(db, "users", uid, "studySessions"), limit(300))),
        ]);
        if (!active) return;
        const userVal = (userSnap.exists() ? userSnap.data() : {}) as { stats?: { currentStreak?: number } };

        const completedChapters = chaptersSnap.docs.filter((d) => Number((d.data() as { progress?: number })?.progress ?? 0) >= 100).length;
        const focusMinutes = sessionsSnap.docs.reduce(
          (sum, d) => sum + Math.max(0, Number((d.data() as { minutes?: number })?.minutes) || 0),
          0,
        );

        setCounts({
          streak: Number(userVal.stats?.currentStreak ?? 0),
          questionsSolved: attemptsSnap.size,
          chaptersCompleted: completedChapters,
          goalsCount: goalsSnap.size,
          notesCount: notesSnap.size,
          focusMinutes,
        });
      } catch {
        // ignore read error
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [uid]);

  const badges = useMemo(
    () => [
      {
        icon: "flame",
        title: "Consistency Streak",
        text: "Study consistently for 7 days in a row",
        current: counts.streak,
        target: 7,
        unit: "days",
        href: "/focus",
      },
      {
        icon: "bolt",
        title: "Fast Solver",
        text: "Solve 100 practice questions across subjects",
        current: counts.questionsSolved,
        target: 100,
        unit: "questions",
        href: "/practice",
      },
      {
        icon: "book",
        title: "Chapter Closer",
        text: "Mark 10 Class 12 chapters complete",
        current: counts.chaptersCompleted,
        target: 10,
        unit: "chapters",
        href: "/study",
      },
      {
        icon: "target",
        title: "Goal Setter",
        text: "Create your first structured exam goal",
        current: counts.goalsCount,
        target: 1,
        unit: "goals",
        href: "/goals",
      },
      {
        icon: "note",
        title: "Knowledge Builder",
        text: "Save 5 revision notes or formula sheets",
        current: counts.notesCount,
        target: 5,
        unit: "notes",
        href: "/notes",
      },
      {
        icon: "timer",
        title: "Deep Focus",
        text: "Log 120 minutes of distraction-free study",
        current: counts.focusMinutes,
        target: 120,
        unit: "min",
        href: "/focus",
      },
    ],
    [counts],
  );

  const unlockedCount = badges.filter((b) => b.current >= b.target).length;

  return (
    <main className="simple-page">
      <div className="simple-head">
        <div>
          <p className="eyebrow">KEEP MOVING</p>
          <h1>Achievements</h1>
          <p className="muted">
            {loading
              ? "Calculating your live milestone progress..."
              : `${unlockedCount} of ${badges.length} milestones unlocked from your real study activity.`}
          </p>
        </div>
        <Link className="primary" href="/">
          <LakshyaIcon name="arrow-left" size={14} /> Back to dashboard
        </Link>
      </div>

      {!uid && !loading && (
        <section className="notice-card">
          <div>
            <strong>Sign in to track cloud milestones.</strong>
            <p>Practice counts, streaks, and chapter completions sync once signed in.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}

      <div className="subject-grid">
        {badges.map((b) => {
          const pct = Math.min(100, Math.round((b.current / b.target) * 100));
          const unlocked = b.current >= b.target;
          return (
            <section className="panel" key={b.title}>
              <div className="subject-top">
                <div className="subject-icon">
                  <LakshyaIcon name={b.icon} size={20} />
                </div>
                <span className={unlocked ? "tag active-tag" : "tag"}>
                  {unlocked ? "Unlocked" : `${pct}%`}
                </span>
              </div>
              <h2 style={{ margin: "14px 0 6px" }}>{b.title}</h2>
              <p className="muted" style={{ margin: 0 }}>
                {b.text}
              </p>
              <div className="bar">
                <i style={{ width: `${pct}%` }} />
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <small className="muted tabular-nums">
                  {Math.min(b.current, b.target)} / {b.target} {b.unit}
                </small>
                <Link className="secondary" href={b.href} style={{ padding: "6px 10px", fontSize: 11 }}>
                  {unlocked ? "View" : "Progress"} <LakshyaIcon name="arrow-right" size={12} />
                </Link>
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}