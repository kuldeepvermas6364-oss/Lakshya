"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";

type RevisionItem = {
  id: string;
  subject: string;
  topic: string;
  reason: string;
  score: string;
  href: string;
  priority: number;
};

const REVISED_KEY = "lakshya_revised_today_v1";

function getTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readRevisedIds(): string[] {
  try {
    const raw = localStorage.getItem(REVISED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { date?: string; ids?: string[] };
    return parsed.date === getTodayKey() && Array.isArray(parsed.ids) ? parsed.ids : [];
  } catch {
    return [];
  }
}

export default function RevisionPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [items, setItems] = useState<RevisionItem[]>([]);
  const [revisedIds, setRevisedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setRevisedIds(readRevisedIds());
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
              setItems([]);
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
        const [{ db }, { collection, getDocs, limit, query }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/firestore"),
        ]);
        const [attemptSnap, taskSnap, chapterSnap] = await Promise.all([
          getDocs(query(collection(db, "users", uid, "practiceAttempts"), limit(200))),
          getDocs(query(collection(db, "users", uid, "plannerTasks"), limit(150))),
          getDocs(query(collection(db, "users", uid, "chapterProgress"), limit(150))),
        ]);
        if (!active) return;
        const queue: RevisionItem[] = [];

        // 1. Weak topics from real practice attempts
        const topicBuckets: Record<string, { subject: string; topic: string; total: number; correct: number }> = {};
        attemptSnap.docs.forEach((d) => {
          const a = d.data() as { subject?: string; chapter?: string; topic?: string; correct?: boolean };
          const subject = String(a?.subject || "General");
          const topic = String(a?.chapter || a?.topic || "Practice set");
          const key = `${subject}::${topic}`;
          if (!topicBuckets[key]) topicBuckets[key] = { subject, topic, total: 0, correct: 0 };
          topicBuckets[key].total += 1;
          if (a?.correct) topicBuckets[key].correct += 1;
        });

        Object.entries(topicBuckets)
          .map(([key, b]) => ({ key, ...b, accuracy: Math.round((b.correct / b.total) * 100) }))
          .filter((b) => b.accuracy < 80)
          .sort((a, b) => a.accuracy - b.accuracy)
          .slice(0, 8)
          .forEach((b) => {
            queue.push({
              id: `weak-${b.key}`,
              subject: b.subject,
              topic: b.topic,
              reason: b.accuracy < 60 ? "Weak accuracy" : "Needs recall",
              score: `${b.accuracy}% accuracy`,
              href: `/practice?subject=${encodeURIComponent(b.subject)}&chapter=${encodeURIComponent(b.topic)}`,
              priority: 1,
            });
          });

        // 2. Pending planner tasks due today or earlier
        const today = getTodayKey();
        taskSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as { title?: string; subjectId?: string; date?: string; completed?: boolean }) }))
          .filter((t) => !t?.completed && String(t?.date || "") <= today)
          .slice(0, 6)
          .forEach((t) => {
            const subject = String(t?.subjectId || "Study");
            const topic = String(t?.title || "Planned session");
            queue.push({
              id: `task-${t.id}`,
              subject,
              topic,
              reason: t?.date === today ? "Due today" : "Overdue task",
              score: String(t?.date || today),
              href: `/planner`,
              priority: 2,
            });
          });

        // 3. In-progress chapters (< 100%)
        chapterSnap.docs
          .map((d) => {
            const raw = d.data() as { progress?: number };
            return { id: d.id, pct: Number(raw?.progress ?? 0) };
          })
          .filter((c) => c.pct > 0 && c.pct < 100)
          .sort((a, b) => a.pct - b.pct)
          .slice(0, 6)
          .forEach((c) => {
            const [subjSlug, ...rest] = c.id.split("-");
            const subject = subjSlug ? subjSlug.charAt(0).toUpperCase() + subjSlug.slice(1) : "Study";
            const topic = rest.join(" ").replace(/\b\w/g, (m) => m.toUpperCase()) || c.id;
            queue.push({
              id: `chap-${c.id}`,
              subject,
              topic,
              reason: "In-progress chapter",
              score: `${c.pct}% complete`,
              href: `/study/chapter?subject=${encodeURIComponent(subject)}&chapter=${encodeURIComponent(topic)}`,
              priority: 3,
            });
          });

        setItems(queue.sort((a, b) => a.priority - b.priority));
      } catch {
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [uid]);

  function toggleRevised(id: string) {
    const next = revisedIds.includes(id) ? revisedIds.filter((x) => x !== id) : [...revisedIds, id];
    setRevisedIds(next);
    try {
      localStorage.setItem(REVISED_KEY, JSON.stringify({ date: getTodayKey(), ids: next }));
    } catch {
      // ignore
    }
  }

  const remainingCount = useMemo(() => items.filter((item) => !revisedIds.includes(item.id)).length, [items, revisedIds]);

  return (
    <main className="simple-page">
      <div className="simple-head">
        <div>
          <p className="eyebrow">SMART RECALL</p>
          <h1>Revision</h1>
          <p className="muted">Built automatically from your weak practice topics, in-progress chapters, and due tasks.</p>
        </div>
        <Link className="primary" href="/practice">
          <LakshyaIcon name="practice" size={15} /> Start practice
        </Link>
      </div>

      {!uid && !loading && (
        <section className="notice-card">
          <div>
            <strong>Sign in for personalized revision cues.</strong>
            <p>Once signed in, Lakshya analyzes your practice accuracy and syllabus progress here.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}

      <section className="card-list">
        <div className="section-title">
          <h2>Today&apos;s revision queue</h2>
          <span className="tag tabular-nums">
            {remainingCount} pending · {items.length} total
          </span>
        </div>

        {loading ? (
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="refresh" size={20} />
            </div>
            <div>
              <h3>Analyzing your recall queue...</h3>
              <p className="muted">Checking practice attempts, chapters, and today&apos;s planner tasks.</p>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="check" size={20} />
            </div>
            <div>
              <h3>No weak topics flagged yet</h3>
              <p className="muted">Solve practice questions or start a chapter in Study to populate your smart revision queue.</p>
            </div>
            <Link className="secondary" href="/study" style={{ marginLeft: "auto" }}>
              Open Study
            </Link>
          </div>
        ) : (
          items.map((x) => {
            const done = revisedIds.includes(x.id);
            return (
              <div className="person-card" key={x.id} style={{ opacity: done ? 0.65 : 1 }}>
                <div className="person-info">
                  <div className="subject-icon">{x.subject.slice(0, 3).toUpperCase()}</div>
                  <div>
                    <strong style={{ textDecoration: done ? "line-through" : "none" }}>{x.topic}</strong>
                    <small>
                      {x.subject} · {x.reason}
                    </small>
                  </div>
                </div>
                <span className="tag tabular-nums">{x.score}</span>
                <div className="person-actions" style={{ display: "flex", gap: 8 }}>
                  <button className={done ? "primary" : "secondary"} onClick={() => toggleRevised(x.id)}>
                    <LakshyaIcon name="check" size={14} /> {done ? "Revised" : "Mark revised"}
                  </button>
                  <Link className="primary" href={x.href}>
                    Revise <LakshyaIcon name="arrow-right" size={14} />
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </section>
    </main>
  );
}
