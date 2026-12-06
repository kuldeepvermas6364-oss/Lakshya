"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";

type GoalItem = {
  id: string;
  title: string;
  target: string;
  progress: number;
  nextStep: string;
  updatedAt?: number;
};

const GUEST_GOALS_KEY = "lakshya_guest_goals_v1";

function readGuestGoals(): GoalItem[] {
  try {
    const raw = localStorage.getItem(GUEST_GOALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestGoals(goals: GoalItem[]) {
  try {
    localStorage.setItem(GUEST_GOALS_KEY, JSON.stringify(goals));
  } catch {
    // ignore quota errors
  }
}

export default function GoalsPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [progress, setProgress] = useState(20);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
              setGoals(readGuestGoals());
              setLoading(false);
            }
          },
          () => {
            if (active) {
              setGoals(readGuestGoals());
              setLoading(false);
            }
          },
        );
      } catch {
        if (active) {
          setGoals(readGuestGoals());
          setLoading(false);
        }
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
    let stopDb = () => {};
    setLoading(true);
    (async () => {
      try {
        const [{ db }, { collection, limit, onSnapshot, query }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/firestore"),
        ]);
        if (!active) return;
        stopDb = onSnapshot(
          query(collection(db, "users", uid, "goals"), limit(100)),
          (snap) => {
            if (!active) return;
            const list = snap.docs
              .map((d) => {
                const item = d.data() as Omit<GoalItem, "id">;
                return {
                  id: d.id,
                  title: String(item.title ?? ""),
                  target: String(item.target ?? "Personal target"),
                  progress: Math.max(0, Math.min(100, Number(item.progress ?? 0))),
                  nextStep: String(item.nextStep ?? "Continue next study block"),
                  updatedAt: Number(item.updatedAt ?? 0),
                };
              })
              .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            setGoals(list);
            setLoading(false);
          },
          (err) => {
            if (active) {
              setError(err.message);
              setLoading(false);
            }
          },
        );
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load goals.");
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
      stopDb();
    };
  }, [uid]);

  async function createGoal(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError("");
    const payload = {
      title: title.trim(),
      target: target.trim() || "Consistent milestone",
      progress: Math.max(0, Math.min(100, Number(progress) || 0)),
      nextStep: nextStep.trim() || "Schedule next focus session",
      updatedAt: Date.now(),
    };
    try {
      if (uid) {
        const [{ db }, { addDoc, collection }] = await Promise.all([import("@/lib/firebase"), import("firebase/firestore")]);
        await addDoc(collection(db, "users", uid, "goals"), payload);
      } else {
        const next = [{ id: `goal-${Date.now()}`, ...payload }, ...goals];
        setGoals(next);
        writeGuestGoals(next);
      }
      setTitle("");
      setTarget("");
      setNextStep("");
      setProgress(20);
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create goal.");
    } finally {
      setSaving(false);
    }
  }

  async function updateProgress(goal: GoalItem, nextProgress: number) {
    const clamped = Math.max(0, Math.min(100, Math.round(nextProgress)));
    try {
      if (uid) {
        const [{ db }, { doc, updateDoc }] = await Promise.all([import("@/lib/firebase"), import("firebase/firestore")]);
        await updateDoc(doc(db, "users", uid, "goals", goal.id), { progress: clamped, updatedAt: Date.now() });
      } else {
        const next = goals.map((g) => (g.id === goal.id ? { ...g, progress: clamped, updatedAt: Date.now() } : g));
        setGoals(next);
        writeGuestGoals(next);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update goal.");
    }
  }

  async function deleteGoal(goalId: string) {
    try {
      if (uid) {
        const [{ db }, { deleteDoc, doc }] = await Promise.all([import("@/lib/firebase"), import("firebase/firestore")]);
        await deleteDoc(doc(db, "users", uid, "goals", goalId));
      } else {
        const next = goals.filter((g) => g.id !== goalId);
        setGoals(next);
        writeGuestGoals(next);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete goal.");
    }
  }

  return (
    <main className="simple-page">
      <div className="simple-head">
        <div>
          <p className="eyebrow">PLAN WITH PURPOSE</p>
          <h1>Goals</h1>
          <p className="muted">Turn big exam targets into real, measurable milestones.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="primary" onClick={() => setShowForm((v) => !v)}>
            <LakshyaIcon name="plus" size={15} /> {showForm ? "Close form" : "New goal"}
          </button>
          <Link className="secondary" href="/planner">
            <LakshyaIcon name="calendar" size={15} /> Plan session
          </Link>
        </div>
      </div>

      {!uid && !loading && (
        <section className="notice-card">
          <div>
            <strong>Saving goals on this browser.</strong>
            <p>Sign in to sync your targets across devices and earn Goal milestones.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}
      {error && <div className="practice-error">{error}</div>}

      {showForm && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={createGoal}>
          <div className="panel-head">
            <div>
              <p className="eyebrow">CREATE GOAL</p>
              <h2>Add target milestone</h2>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12 }}>
            <label className="lk-field">
              <span>Goal Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Complete Class 12 Physics" required />
            </label>
            <label className="lk-field">
              <span>Target Metric</span>
              <input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="e.g. 95%+ in Boards / 14 chapters" />
            </label>
            <label className="lk-field">
              <span>Next Action</span>
              <input value={nextStep} onChange={(e) => setNextStep(e.target.value)} placeholder="e.g. Solve Electrostatics PYQs" />
            </label>
            <label className="lk-field">
              <span>Initial Progress ({progress}%)</span>
              <input type="range" min={0} max={100} value={progress} onChange={(e) => setProgress(Number(e.target.value))} />
            </label>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
            <button type="submit" className="primary" disabled={saving}>
              <LakshyaIcon name="save" size={14} /> {saving ? "Saving..." : "Save goal"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="target" size={20} />
            </div>
            <div>
              <h3>Loading your goals...</h3>
              <p className="muted">Checking saved exam targets.</p>
            </div>
          </div>
        </section>
      ) : goals.length === 0 ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="target" size={20} />
            </div>
            <div>
              <h3>No goals added yet</h3>
              <p className="muted">Create your first exam or syllabus goal to track progress week by week.</p>
            </div>
            <button className="primary" style={{ marginLeft: "auto" }} onClick={() => setShowForm(true)}>
              <LakshyaIcon name="plus" size={14} /> Create first goal
            </button>
          </div>
        </section>
      ) : (
        <div className="section-grid">
          {goals.map((g) => (
            <section className="panel" key={g.id}>
              <div className="panel-head">
                <div>
                  <p className="eyebrow">{g.progress >= 100 ? "COMPLETED" : "ACTIVE GOAL"}</p>
                  <h2>{g.title}</h2>
                </div>
                <strong className="tabular-nums" style={{ fontSize: 18 }}>
                  {g.progress}%
                </strong>
              </div>
              <p className="muted">{g.target}</p>
              <div className="bar">
                <i style={{ width: `${g.progress}%` }} />
              </div>
              <p className="muted">
                Next: <b>{g.nextStep}</b>
              </p>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <button className="secondary" onClick={() => updateProgress(g, g.progress - 10)} disabled={g.progress <= 0}>
                  -10%
                </button>
                <button className="secondary" onClick={() => updateProgress(g, g.progress + 10)} disabled={g.progress >= 100}>
                  +10%
                </button>
                <button className={g.progress >= 100 ? "primary" : "secondary"} onClick={() => updateProgress(g, g.progress >= 100 ? 50 : 100)}>
                  <LakshyaIcon name="check" size={13} /> {g.progress >= 100 ? "Completed" : "Mark complete"}
                </button>
                <button className="secondary" onClick={() => deleteGoal(g.id)} aria-label={`Delete ${g.title}`} style={{ marginLeft: "auto" }}>
                  <LakshyaIcon name="trash" size={14} />
                </button>
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
