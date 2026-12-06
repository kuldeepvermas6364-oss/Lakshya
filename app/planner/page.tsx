"use client";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";

type Task = {
  id: string;
  title: string;
  subjectId?: string;
  date: string;
  time?: string;
  durationMinutes: number;
  completed: boolean;
};

const subjects = ["Physics", "Chemistry", "Mathematics", "English", "Hindi", "Practice", "Revision", "Other"];
const GUEST_KEY = "lakshya_guest_planner_v1";

const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const formatDate = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${value}T00:00:00`));

function readGuestTasks(): Task[] {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestTasks(tasks: Task[]) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(tasks));
  } catch {
    // ignore storage quota failures
  }
}

export default function PlannerPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [selectedDate, setSelectedDate] = useState(today());
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState("Physics");
  const [time, setTime] = useState("18:00");
  const [duration, setDuration] = useState(60);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    let unsubAuth = () => {};
    (async () => {
      try {
        const [{ auth }, { onAuthStateChanged }] = await Promise.all([import("@/lib/firebase"), import("firebase/auth")]);
        if (!alive) return;
        unsubAuth = onAuthStateChanged(
          auth,
          (u) => {
            if (!alive) return;
            setUid(u?.uid ?? null);
            if (!u) {
              setAllTasks(readGuestTasks());
              setLoading(false);
            }
          },
          () => {
            if (alive) {
              setUid(null);
              setAllTasks(readGuestTasks());
              setLoading(false);
            }
          },
        );
      } catch {
        if (alive) {
          setAllTasks(readGuestTasks());
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    if (!uid) {
      setAllTasks(readGuestTasks());
      setLoading(false);
      return;
    }
    let alive = true;
    let unsubDb = () => {};
    setLoading(true);
    setError("");
    (async () => {
      try {
        const [{ db }, { collection, limit, onSnapshot, query }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/firestore"),
        ]);
        if (!alive) return;
        unsubDb = onSnapshot(
          query(collection(db, "users", uid, "plannerTasks"), limit(200)),
          (snap) => {
            if (!alive) return;
            const list = snap.docs.map((d) => {
              const item = d.data() as Omit<Task, "id">;
              return {
                id: d.id,
                title: String(item.title ?? ""),
                subjectId: item.subjectId,
                date: String(item.date ?? today()),
                time: item.time,
                durationMinutes: Number(item.durationMinutes ?? 60),
                completed: Boolean(item.completed),
              };
            });
            setAllTasks(list);
            setLoading(false);
          },
          (err) => {
            if (!alive) return;
            setError(err.message || "Could not load your plan.");
            setLoading(false);
          },
        );
      } catch (e) {
        if (alive) {
          setError(e instanceof Error ? e.message : "Could not load your plan.");
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
      unsubDb();
    };
  }, [uid]);

  const tasks = useMemo(
    () =>
      allTasks
        .filter((item) => item.date === selectedDate)
        .sort((a, b) => (a.time || "").localeCompare(b.time || "")),
    [allTasks, selectedDate],
  );

  async function addTask(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setAdding(true);
    setError("");
    const payload = {
      title: title.trim(),
      subjectId,
      date: selectedDate,
      time,
      durationMinutes: Math.max(5, Number(duration)),
      completed: false,
    };
    try {
      if (uid) {
        const { savePlannerTask } = await import("@/lib/study-storage");
        await savePlannerTask(uid, payload);
      } else {
        const next = [...allTasks, { id: `local-${Date.now()}`, ...payload }];
        setAllTasks(next);
        writeGuestTasks(next);
      }
      setTitle("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save task.");
    } finally {
      setAdding(false);
    }
  }

  async function toggle(task: Task) {
    setError("");
    try {
      if (uid) {
        const { updatePlannerTask } = await import("@/lib/study-storage");
        await updatePlannerTask(uid, task.id, { completed: !task.completed });
      } else {
        const next = allTasks.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t));
        setAllTasks(next);
        writeGuestTasks(next);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update task.");
    }
  }

  async function remove(task: Task) {
    setError("");
    try {
      if (uid) {
        const { deletePlannerTask } = await import("@/lib/study-storage");
        await deletePlannerTask(uid, task.id);
      } else {
        const next = allTasks.filter((t) => t.id !== task.id);
        setAllTasks(next);
        writeGuestTasks(next);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete task.");
    }
  }

  const minutes = useMemo(() => tasks.reduce((n, t) => n + (t.durationMinutes || 0), 0), [tasks]);
  const completed = tasks.filter((t) => t.completed).length;

  return (
    <main className="page planner-page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">PLAN WITH PURPOSE</p>
          <h1>Study Planner</h1>
          <p className="muted">A real plan that syncs with your dashboard, focus timer, and revision queue.</p>
        </div>
        <Link className="secondary" href="/goals">
          View goals <LakshyaIcon name="arrow-right" size={14} />
        </Link>
      </div>

      {!uid && !loading && (
        <section className="notice-card">
          <div>
            <strong>Saving locally on this browser.</strong>
            <p>Sign in to sync your study sessions across devices.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}
      {error && <div className="practice-error">{error}</div>}

      <section className="panel planner-builder">
        <div className="panel-head">
          <div>
            <p className="eyebrow">BUILD A SESSION</p>
            <h2>Add to your plan</h2>
          </div>
          <span className="tag tabular-nums">{minutes} MIN PLANNED</span>
        </div>
        <form onSubmit={addTask} className="builder-grid">
          <label>
            Task
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Electrostatics revision" required />
          </label>
          <label>
            Subject
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Date
            <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} required />
          </label>
          <label>
            Time
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
          </label>
          <label>
            Duration
            <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              <option value={25}>25 min</option>
              <option value={45}>45 min</option>
              <option value={60}>60 min</option>
              <option value={90}>90 min</option>
              <option value={120}>120 min</option>
            </select>
          </label>
          <button className="primary" disabled={adding}>
            <LakshyaIcon name="plus" size={14} />
            {adding ? "Saving..." : "Add session"}
          </button>
        </form>
      </section>

      <section className="panel planner-list">
        <div className="panel-head">
          <div>
            <p className="eyebrow">YOUR SCHEDULE</p>
            <h2>{formatDate(selectedDate)}</h2>
          </div>
          <span className="tag tabular-nums">
            {completed}/{tasks.length} COMPLETE
          </span>
        </div>
        {loading ? (
          <div className="empty-state">
            <div className="loader">
              <LakshyaIcon name="sparkles" size={18} />
            </div>
            <div>
              <h3>Loading your plan...</h3>
              <p className="muted">Syncing your saved sessions.</p>
            </div>
          </div>
        ) : tasks.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="calendar" size={20} />
            </div>
            <div>
              <h3>No sessions planned</h3>
              <p className="muted">Add one realistic study block for this date to get started.</p>
            </div>
          </div>
        ) : (
          tasks.map((task) => (
            <div className={`timeline-item ${task.completed ? "planner-done" : ""}`} key={task.id}>
              <div className="time tabular-nums">{task.time || "--"}</div>
              <div className="dot" />
              <div className="session">
                <span className="tag">{task.subjectId || "Study"}</span>
                <h3>{task.title}</h3>
                <small className="tabular-nums">{task.durationMinutes} min</small>
              </div>
              <button className={task.completed ? "primary" : "secondary"} onClick={() => toggle(task)}>
                {task.completed ? (
                  <>
                    <LakshyaIcon name="check" size={13} /> Done
                  </>
                ) : (
                  <>Complete</>
                )}
              </button>
              <button className="planner-delete" aria-label={`Delete ${task.title}`} onClick={() => remove(task)}>
                <LakshyaIcon name="trash" size={15} />
              </button>
            </div>
          ))
        )}
      </section>

      <div className="planner-nav">
        <button className="secondary" onClick={() => setSelectedDate(today())}>
          Today
        </button>
        <button
          className="secondary"
          onClick={() => {
            const d = new Date(`${selectedDate}T00:00:00`);
            d.setDate(d.getDate() - 1);
            setSelectedDate(d.toISOString().slice(0, 10));
          }}
        >
          <LakshyaIcon name="chevron-left" size={14} /> Previous
        </button>
        <button
          className="secondary"
          onClick={() => {
            const d = new Date(`${selectedDate}T00:00:00`);
            d.setDate(d.getDate() + 1);
            setSelectedDate(d.toISOString().slice(0, 10));
          }}
        >
          Next <LakshyaIcon name="chevron-right" size={14} />
        </button>
      </div>

      <style jsx>{`
        .planner-builder,
        .planner-list {
          max-width: 1000px;
          margin: 0 auto 16px;
        }
        .planner-builder {
          padding: 20px;
        }
        .builder-grid {
          display: grid;
          grid-template-columns: 2fr 1.2fr 1.1fr 1fr 1fr auto;
          gap: 10px;
          align-items: end;
          margin-top: 15px;
        }
        .builder-grid label {
          font-size: 9px;
          color: #777f90;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .builder-grid input,
        .builder-grid select {
          display: block;
          width: 100%;
          margin-top: 6px;
          border: 1px solid #e1e4ec;
          background: #fff;
          border-radius: 11px;
          padding: 11px;
          font-size: 11px;
          color: #252a3b;
          outline: none;
          box-sizing: border-box;
        }
        .planner-list {
          padding: 20px;
        }
        .planner-list .timeline-item {
          position: relative;
        }
        .planner-list .session {
          min-width: 0;
        }
        .planner-done .session h3 {
          text-decoration: line-through;
          opacity: 0.58;
        }
        .planner-delete {
          border: 0;
          background: transparent;
          opacity: 0.55;
          cursor: pointer;
          padding: 8px;
          display: grid;
          place-items: center;
        }
        .planner-delete:hover {
          opacity: 1;
          color: #dc2626;
        }
        .planner-nav {
          max-width: 1000px;
          margin: auto;
          display: flex;
          gap: 8px;
          justify-content: flex-end;
        }
        .loader {
          animation: spin 1s linear infinite;
          color: #635bff;
        }
        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }
        @media (max-width: 1100px) {
          .builder-grid {
            grid-template-columns: 1fr 1fr 1fr;
          }
          .builder-grid button {
            grid-column: 1/-1;
          }
        }
        @media (max-width: 700px) {
          .builder-grid {
            grid-template-columns: 1fr;
          }
          .planner-nav {
            justify-content: flex-start;
            flex-wrap: wrap;
          }
          .planner-list,
          .planner-builder {
            padding: 16px;
          }
          .planner-list .timeline-item {
            grid-template-columns: 52px 14px 1fr auto;
          }
          .planner-delete {
            grid-column: 4;
            grid-row: 1;
          }
          .planner-list .timeline-item > button:not(.planner-delete) {
            grid-column: 3/5;
            justify-self: start;
            margin-top: 4px;
          }
        }
      `}</style>
    </main>
  );
}
