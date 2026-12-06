"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";
import { DEFAULT_APP_CONFIG, subscribeToAppConfig, type AppGlobalConfig } from "../../lib/admin-config";

const WAITLIST_KEY = "lakshya_pro_waitlist_v1";

export default function PremiumPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [joinedWaitlist, setJoinedWaitlist] = useState(false);
  const [saving, setSaving] = useState(false);
  const [appConfig, setAppConfig] = useState<AppGlobalConfig>(DEFAULT_APP_CONFIG);

  useEffect(() => subscribeToAppConfig(setAppConfig), []);

  useEffect(() => {
    try {
      if (localStorage.getItem(WAITLIST_KEY) === "1") setJoinedWaitlist(true);
    } catch {
      // ignore
    }
    let active = true;
    let stopAuth = () => {};
    (async () => {
      try {
        const [{ auth, db }, { onAuthStateChanged }, { doc, getDoc }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/auth"),
          import("firebase/firestore"),
        ]);
        if (!active) return;
        stopAuth = onAuthStateChanged(auth, async (user) => {
          if (!active) return;
          setUid(user?.uid ?? null);
          if (user) {
            const snap = await getDoc(doc(db, "users", user.uid, "proWaitlist", "status")).catch(() => null);
            if (active && snap?.exists()) setJoinedWaitlist(Boolean(snap.data()?.joined ?? false));
          }
        });
      } catch {
        // ignore offline errors
      }
    })();
    return () => {
      active = false;
      stopAuth();
    };
  }, []);

  async function toggleWaitlist() {
    setSaving(true);
    const next = !joinedWaitlist;
    try {
      localStorage.setItem(WAITLIST_KEY, next ? "1" : "0");
      if (uid) {
        const [{ db }, { doc, setDoc }] = await Promise.all([import("@/lib/firebase"), import("firebase/firestore")]);
        await setDoc(doc(db, "users", uid, "proWaitlist", "status"), { joined: next, updatedAt: Date.now() }, { merge: true });
      }
      setJoinedWaitlist(next);
    } finally {
      setSaving(false);
    }
  }

  const features = [
    {
      icon: "bolt",
      badge: "ACTIVE NOW",
      title: "JEE & Board Practice",
      desc: "Real AI-generated MCQs, PYQ trend analysis, and accuracy tracking across Class 12 chapters.",
      href: "/pyq",
      cta: "Open PYQ Intelligence",
    },
    {
      icon: "brain",
      badge: "ACTIVE NOW",
      title: "AI Study Workspace",
      desc: "Chapter notes, flashcards, tricky questions, NCERT viewer, and custom educational diagrams.",
      href: "/study",
      cta: "Open Study Library",
    },
    {
      icon: "timer",
      badge: "ACTIVE NOW",
      title: "Focus & Analytics",
      desc: "Deep-work timer synced with your planner, live streaks, and subject-wise progress reports.",
      href: "/focus",
      cta: "Start Focus Mode",
    },
  ];

  return (
    <main className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">LAKSHYA WORKSPACE</p>
          <h1>Study without limits.</h1>
          <p className="muted">All core AI tutoring, practice, NCERT, and planner tools are live right now — plus upcoming Pro sync perks.</p>
        </div>
        <Link href="/study" className="secondary">
          <LakshyaIcon name="arrow-left" size={14} /> Back to Study
        </Link>
      </div>

      <section className="stats-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))" }}>
        {features.map((f) => (
          <div className="stat-card" key={f.title} style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 10 }}>
            <div>
              <p style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <LakshyaIcon name={f.icon} size={13} /> {f.badge}
              </p>
              <strong style={{ fontSize: 20 }}>{f.title}</strong>
              <small style={{ marginTop: 6, display: "block" }}>{f.desc}</small>
            </div>
            <Link className="secondary" href={f.href} style={{ marginTop: 8, alignSelf: "flex-start" }}>
              {f.cta} <LakshyaIcon name="arrow-right" size={13} />
            </Link>
          </div>
        ))}
      </section>

      <section className="panel" style={{ marginTop: 18, padding: 28 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 18, flexWrap: "wrap" }}>
          <div style={{ maxWidth: 640 }}>
            <p className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <LakshyaIcon name="crown" size={14} /> LAKSHYA PRO EARLY ACCESS
            </p>
            <h2 style={{ margin: "6px 0 8px" }}>{appConfig.proHeadline || "Offline Study Packs & Custom Mock Exam Engine"}</h2>
            <p className="muted" style={{ margin: 0 }}>
              Reserve early access for unlimited high-resolution concept diagrams, printable full-length JEE mock tests, and offline PDF sync.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {appConfig.proEarlyAccessOpen ? (
              <button className={joinedWaitlist ? "secondary" : "primary"} onClick={toggleWaitlist} disabled={saving}>
                <LakshyaIcon name={joinedWaitlist ? "check" : "sparkles"} size={15} />
                {saving ? "Saving..." : joinedWaitlist ? "On Early Access List" : "Join Pro Early Access"}
              </button>
            ) : (
              <span className="tag">Early Access Waitlist Paused</span>
            )}
            <Link href="/study" className="secondary">
              Continue studying <LakshyaIcon name="arrow-right" size={14} />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
