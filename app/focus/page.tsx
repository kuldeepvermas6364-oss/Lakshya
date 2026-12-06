"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";

const PRESETS = [15, 25, 45, 60] as const;
const SUBJECTS = ["Physics", "Chemistry", "Mathematics", "English", "Hindi", "Revision", "Practice"];
const GUEST_FOCUS_KEY = "lakshya_guest_focus_v1";

type PlannerTaskOption = {
  id: string;
  title: string;
  subjectId?: string;
};

type FocusSessionRecord = {
  seconds: number;
  running: boolean;
  updatedAt: number;
  minutesPreset?: number;
  taskTitle?: string;
  subject?: string;
};

function todayDateStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function FocusPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [presetMinutes, setPresetMinutes] = useState<number>(25);
  const [seconds, setSeconds] = useState<number>(25 * 60);
  const [running, setRunning] = useState(false);
  const [subject, setSubject] = useState("Physics");
  const [taskTitle, setTaskTitle] = useState("Deep Concept & Problem Solving");
  const [plannedTasks, setPlannedTasks] = useState<PlannerTaskOption[]>([]);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [savingSession, setSavingSession] = useState(false);

  const deadlineRef = useRef<number | null>(null);
  const syncingRef = useRef(false);
  const completedLockRef = useRef(false);

  const loadTodayTotals = useCallback(async (userId: string | null) => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    if (!userId) {
      try {
        const raw = JSON.parse(localStorage.getItem(GUEST_FOCUS_KEY) || "[]") as { minutes?: number; createdAt?: number }[];
        const mins = Array.isArray(raw)
          ? raw
              .filter((x) => Number(x?.createdAt || 0) >= startOfDay.getTime())
              .reduce((sum, x) => sum + Math.max(0, Number(x?.minutes) || 0), 0)
          : 0;
        setTodayMinutes(mins);
      } catch {
        setTodayMinutes(0);
      }
      return;
    }
    try {
      const { getStudyTotals } = await import("@/lib/dashboard-data");
      const sec = await getStudyTotals(userId, startOfDay);
      setTodayMinutes(Math.round(sec / 60));
    } catch {
      // ignore read errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    let stopAuth = () => {};
    (async () => {
      try {
        const [{ auth }, { onAuthStateChanged }] = await Promise.all([import("@/lib/firebase"), import("firebase/auth")]);
        if (!active) return;
        stopAuth = onAuthStateChanged(auth, (user) => {
          if (!active) return;
          setUid(user?.uid ?? null);
          void loadTodayTotals(user?.uid ?? null);
          if (!user) {
            try {
              const localTasks = JSON.parse(localStorage.getItem("lakshya_guest_planner_v1") || "[]") as {
                id: string;
                title: string;
                subjectId?: string;
                date?: string;
                completed?: boolean;
              }[];
              if (Array.isArray(localTasks)) {
                const todays = localTasks.filter((t) => !t.completed && t.date === todayDateStr());
                setPlannedTasks(todays);
                if (todays[0]) {
                  setTaskTitle(todays[0].title);
                  if (todays[0].subjectId) setSubject(todays[0].subjectId);
                }
              }
            } catch {
              // ignore
            }
          }
        });
      } catch {
        if (active) void loadTodayTotals(null);
      }
    })();
    return () => {
      active = false;
      stopAuth();
    };
  }, [loadTodayTotals]);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    let stopFocus = () => {};
    let stopPlanner = () => {};
    (async () => {
      try {
        const [{ db }, { collection, doc, limit, onSnapshot, query, where }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/firestore"),
        ]);
        if (!active) return;

        stopFocus = onSnapshot(
          doc(db, "users", uid, "focus", "current"),
          (snap) => {
            if (!active || syncingRef.current || !snap.exists()) return;
            const data = snap.data() as FocusSessionRecord;
            if (typeof data.minutesPreset === "number" && data.minutesPreset > 0) setPresetMinutes(data.minutesPreset);
            if (typeof data.seconds === "number" && !running) setSeconds(Math.max(0, data.seconds));
            if (typeof data.taskTitle === "string" && data.taskTitle.trim()) setTaskTitle(data.taskTitle);
            if (typeof data.subject === "string" && data.subject.trim()) setSubject(data.subject);
          },
          () => {},
        );

        const today = todayDateStr();
        stopPlanner = onSnapshot(
          query(collection(db, "users", uid, "plannerTasks"), where("date", "==", today), limit(50)),
          (snap) => {
            if (!active) return;
            const todays = snap.docs
              .map((d) => {
                const item = d.data() as { title?: string; subjectId?: string; date?: string; completed?: boolean };
                return {
                  id: d.id,
                  title: String(item.title || ""),
                  subjectId: item.subjectId,
                  date: item.date,
                  completed: Boolean(item.completed),
                };
              })
              .filter((t) => !t.completed);
            setPlannedTasks(todays);
            if (todays[0] && taskTitle === "Deep Concept & Problem Solving") {
              setTaskTitle(todays[0].title);
              if (todays[0].subjectId) setSubject(todays[0].subjectId);
            }
          },
          () => {},
        );
      } catch {
        // ignore offline Firestore
      }
    })();
    return () => {
      active = false;
      stopFocus();
      stopPlanner();
    };
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const persistCompletedMinutes = useCallback(
    async (minutesToLog: number) => {
      const cleanMins = Math.max(1, Math.round(minutesToLog));
      setSavingSession(true);
      try {
        if (uid) {
          const { saveStudySession } = await import("@/lib/study-storage");
          await saveStudySession(uid, subject.toLowerCase(), cleanMins);
          await loadTodayTotals(uid);
        } else {
          const existing = JSON.parse(localStorage.getItem(GUEST_FOCUS_KEY) || "[]");
          const next = [
            { subjectId: subject.toLowerCase(), minutes: cleanMins, createdAt: Date.now() },
            ...(Array.isArray(existing) ? existing : []),
          ];
          localStorage.setItem(GUEST_FOCUS_KEY, JSON.stringify(next));
          await loadTodayTotals(null);
        }
        setStatusMessage(`Logged ${cleanMins} min for ${subject} (${taskTitle}).`);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : "Could not log study session.");
      } finally {
        setSavingSession(false);
      }
    },
    [uid, subject, taskTitle, loadTodayTotals],
  );

  useEffect(() => {
    if (!running) {
      deadlineRef.current = null;
      return;
    }
    completedLockRef.current = false;
    deadlineRef.current = Date.now() + seconds * 1000;

    const id = window.setInterval(() => {
      if (!deadlineRef.current) return;
      const remaining = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setSeconds(remaining);
      if (remaining <= 0 && !completedLockRef.current) {
        completedLockRef.current = true;
        setRunning(false);
        deadlineRef.current = null;
        void persistCompletedMinutes(presetMinutes);
        setSeconds(presetMinutes * 60);
      }
    }, 500);

    return () => window.clearInterval(id);
  }, [running, presetMinutes, persistCompletedMinutes]); // eslint-disable-line react-hooks/exhaustive-deps

  const syncRealtimeState = useCallback(
    async (nextRunning: boolean, nextSeconds: number, nextPreset = presetMinutes) => {
      if (!uid) return;
      try {
        const [{ db }, { doc, setDoc }] = await Promise.all([import("@/lib/firebase"), import("firebase/firestore")]);
        syncingRef.current = true;
        await setDoc(
          doc(db, "users", uid, "focus", "current"),
          {
            seconds: nextSeconds,
            running: nextRunning,
            minutesPreset: nextPreset,
            taskTitle,
            subject,
            updatedAt: Date.now(),
          } satisfies FocusSessionRecord,
          { merge: true },
        );
      } catch {
        // ignore optional focus sync errors
      } finally {
        window.setTimeout(() => {
          syncingRef.current = false;
        }, 100);
      }
    },
    [uid, presetMinutes, taskTitle, subject],
  );

  function selectPreset(mins: number) {
    setRunning(false);
    setPresetMinutes(mins);
    setSeconds(mins * 60);
    setStatusMessage("");
    void syncRealtimeState(false, mins * 60, mins);
  }

  function toggleRun() {
    const next = !running;
    setRunning(next);
    setStatusMessage("");
    void syncRealtimeState(next, seconds);
  }

  function resetTimer() {
    setRunning(false);
    const resetSec = presetMinutes * 60;
    setSeconds(resetSec);
    void syncRealtimeState(false, resetSec);
  }

  async function logElapsedNow() {
    const elapsedSec = Math.max(0, presetMinutes * 60 - seconds);
    const elapsedMins = Math.max(1, Math.round(elapsedSec / 60));
    setRunning(false);
    setSeconds(presetMinutes * 60);
    await persistCompletedMinutes(elapsedMins);
    void syncRealtimeState(false, presetMinutes * 60);
  }

  const totalSec = presetMinutes * 60;
  const elapsedSec = Math.max(0, totalSec - seconds);
  const pct = totalSec > 0 ? Math.min(100, Math.round((elapsedSec / totalSec) * 100)) : 0;
  const m = String(Math.floor(seconds / 60)).padStart(2, "0");
  const s = String(seconds % 60).padStart(2, "0");

  return (
    <main className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">DEEP WORK</p>
          <h1>Focus Mode</h1>
          <p className="muted">Pick a subject or today&apos;s planned session. Completed blocks automatically log to your analytics.</p>
        </div>
        <div className="tag tabular-nums" style={{ padding: "10px 14px", fontSize: 12 }}>
          <LakshyaIcon name="flame" size={14} /> {todayMinutes} min focused today
        </div>
      </div>

      {statusMessage && (
        <div className="notice-card" style={{ maxWidth: 740, margin: "0 auto 16px" }}>
          <span>
            <LakshyaIcon name="check" size={14} /> {statusMessage}
          </span>
          <Link className="secondary" href="/analytics">
            View analytics <LakshyaIcon name="arrow-right" size={13} />
          </Link>
        </div>
      )}

      <section className="panel focus-panel" style={{ maxWidth: 740, margin: "0 auto" }}>
        <div className="panel-head">
          <div>
            <p className="eyebrow">ACTIVE SESSION</p>
            <h2>
              {subject} — {taskTitle}
            </h2>
          </div>
          <span className="live-dot">{running ? "● FOCUSING" : "● READY"}</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: 10, marginBottom: 14 }}>
          <label className="lk-field" style={{ marginBottom: 0 }}>
            <span>Subject</span>
            <select value={subject} onChange={(e) => setSubject(e.target.value)} disabled={running}>
              {SUBJECTS.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </label>
          <label className="lk-field" style={{ marginBottom: 0 }}>
            <span>Focus Task</span>
            <input
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="What are you studying right now?"
              disabled={running}
            />
          </label>
        </div>

        {plannedTasks.length > 0 && (
          <div className="lk-tabs" style={{ marginBottom: 8 }}>
            {plannedTasks.slice(0, 4).map((t) => (
              <button
                key={t.id}
                type="button"
                className={`lk-tab ${taskTitle === t.title ? "active" : ""}`}
                disabled={running}
                onClick={() => {
                  setTaskTitle(t.title);
                  if (t.subjectId) setSubject(t.subjectId);
                }}
              >
                <LakshyaIcon name="calendar" size={12} /> {t.title}
              </button>
            ))}
          </div>
        )}

        <div className="lk-tabs" style={{ justifyContent: "center", marginTop: 10 }}>
          {PRESETS.map((mins) => (
            <button
              key={mins}
              type="button"
              className={`lk-tab tabular-nums ${presetMinutes === mins ? "active" : ""}`}
              onClick={() => selectPreset(mins)}
            >
              {mins} min
            </button>
          ))}
        </div>

        <div className="timer">
          <div
            className="timer-circle"
            style={{
              background: `radial-gradient(circle at 50% 42%, #fff 0 58%, transparent 59%), conic-gradient(var(--primary) 0 ${Math.max(3, pct)}%, #ececf5 ${Math.max(3, pct)}% 100%)`,
            }}
          >
            <span className="tabular-nums">
              {m}:{s}
            </span>
            <small>{running ? "IN PROGRESS" : "FOCUS"}</small>
          </div>
        </div>

        <div className="timer-controls" style={{ flexWrap: "wrap" }}>
          <button className="primary" onClick={toggleRun}>
            <LakshyaIcon name={running ? "pause" : "play"} size={14} />
            {running ? "Pause" : "Start focus"}
          </button>
          <button className="secondary" onClick={resetTimer}>
            <LakshyaIcon name="rotate" size={14} /> Reset
          </button>
          {elapsedSec >= 60 && (
            <button className="secondary" onClick={logElapsedNow} disabled={savingSession}>
              <LakshyaIcon name="check" size={14} /> {savingSession ? "Logging..." : "Finish & log"}
            </button>
          )}
        </div>

        <p className="muted center" style={{ marginTop: 14 }}>
          {presetMinutes} min deep work · Take a 5 min break when done
        </p>
      </section>
    </main>
  );
}
