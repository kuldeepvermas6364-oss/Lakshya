"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";
import { DEFAULT_APP_CONFIG, subscribeToAppConfig, type AppGlobalConfig } from "../../lib/admin-config";

type NotificationItem = {
  id: string;
  icon: string;
  title: string;
  text: string;
  time: string;
  href: string;
};

const READ_KEY = "lakshya_notifications_read_v1";

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readPersistedIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(READ_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

export default function NotificationsPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [appConfig, setAppConfig] = useState<AppGlobalConfig>(DEFAULT_APP_CONFIG);

  useEffect(() => subscribeToAppConfig(setAppConfig), []);

  useEffect(() => {
    setReadIds(readPersistedIds());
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
              // Check guest planner tasks if any
              const guestItems: NotificationItem[] = [];
              try {
                const tasks = JSON.parse(localStorage.getItem("lakshya_guest_planner_v1") || "[]") as {
                  id: string;
                  title: string;
                  date?: string;
                  time?: string;
                  completed?: boolean;
                }[];
                if (Array.isArray(tasks)) {
                  tasks
                    .filter((t) => !t.completed && t.date === todayStr())
                    .slice(0, 4)
                    .forEach((t) => {
                      guestItems.push({
                        id: `guest-task-${t.id}`,
                        icon: "calendar",
                        title: "Study session scheduled today",
                        text: `${t.title}${t.time ? ` at ${t.time}` : ""}`,
                        time: "Today",
                        href: "/planner",
                      });
                    });
                }
              } catch {
                // ignore
              }
              setItems(guestItems);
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
        const [{ db }, { collection, doc, getDoc, getDocs }, { listFriendRequests }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/firestore"),
          import("@/lib/social-graph"),
        ]);
        const [userSnap, tasksSnap, attemptsSnap, friendReqs] = await Promise.all([
          getDoc(doc(db, "users", uid)).catch(() => null),
          getDocs(collection(db, "users", uid, "plannerTasks")).catch(() => null),
          getDocs(collection(db, "users", uid, "practiceAttempts")).catch(() => null),
          listFriendRequests(uid, 10).catch(() => ({ incoming: [], outgoing: [] })),
        ]);
        if (!active) return;

        const alerts: NotificationItem[] = [];
        const val = (userSnap?.exists() ? userSnap.data() : {}) as Record<string, unknown>;
        const today = todayStr();

        // Incoming friend requests
        friendReqs.incoming.forEach((req) => {
          alerts.push({
            id: `freq-${req.id}`,
            icon: "user-plus",
            title: "New friend request",
            text: "A student wants to connect with you on Lakshya.",
            time: req.createdAt ? new Date(req.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "Recent",
            href: "/friends",
          });
        });

        // Due planner tasks
        tasksSnap?.docs
          .filter((d) => {
            const t = d.data() as { date?: string; completed?: boolean };
            return !t?.completed && String(t?.date || "") === today;
          })
          .slice(0, 5)
          .forEach((d) => {
            const t = d.data() as { title?: string; time?: string };
            alerts.push({
              id: `plan-${d.id}`,
              icon: "calendar",
              title: "Planned for today",
              text: `${t.title || "Study session"}${t.time ? ` at ${t.time}` : ""}`,
              time: "Today",
              href: "/planner",
            });
          });

        // Weak topics needing revision
        const byChapter: Record<string, { subject: string; chapter: string; total: number; correct: number }> = {};
        attemptsSnap?.docs.forEach((d) => {
          const a = d.data() as { subject?: string; chapter?: string; correct?: boolean };
          const subject = String(a?.subject || "General");
          const chapter = String(a?.chapter || "Practice");
          const k = `${subject}::${chapter}`;
          if (!byChapter[k]) byChapter[k] = { subject, chapter, total: 0, correct: 0 };
          byChapter[k].total += 1;
          if (a?.correct) byChapter[k].correct += 1;
        });
        Object.entries(byChapter)
          .filter(([, c]) => c.total >= 2 && c.correct / c.total < 0.65)
          .slice(0, 3)
          .forEach(([k, c]) => {
            const pct = Math.round((c.correct / c.total) * 100);
            alerts.push({
              id: `rev-${k}`,
              icon: "refresh",
              title: "Revision recommended",
              text: `${c.chapter} (${c.subject}) accuracy is ${pct}% — added to your revision queue.`,
              time: "Queue",
              href: "/revision",
            });
          });

        // Streak achievement alert
        const streak = Number((val.stats as { currentStreak?: number } | undefined)?.currentStreak || 0);
        if (streak > 0) {
          alerts.push({
            id: `streak-${streak}`,
            icon: "flame",
            title: `${streak}-day study streak`,
            text: "Keep a focused study block today to protect your streak.",
            time: "Active",
            href: "/focus",
          });
        }

        setItems(alerts);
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

  function markAllRead() {
    const allIds = Array.from(new Set([...readIds, ...items.map((i) => i.id)]));
    setReadIds(allIds);
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(allIds));
    } catch {
      // ignore
    }
  }

  function markOneRead(id: string) {
    if (readIds.includes(id)) return;
    const next = [...readIds, id];
    setReadIds(next);
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const allItems = useMemo(() => {
    if (!appConfig.broadcastTitle || !appConfig.broadcastMessage) return items;
    const broadcastItem: NotificationItem = {
      id: `broadcast-${appConfig.broadcastAt || 1}`,
      icon: "bell",
      title: appConfig.broadcastTitle,
      text: appConfig.broadcastMessage,
      time: appConfig.broadcastAt
        ? new Date(appConfig.broadcastAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
        : "Notice",
      href: "/",
    };
    return [broadcastItem, ...items];
  }, [appConfig.broadcastAt, appConfig.broadcastMessage, appConfig.broadcastTitle, items]);

  const unreadCount = useMemo(() => allItems.filter((item) => !readIds.includes(item.id)).length, [allItems, readIds]);

  return (
    <main className="simple-page">
      <div className="simple-head">
        <div>
          <p className="eyebrow">STAY IN THE LOOP</p>
          <h1>Notifications</h1>
          <p className="muted">
            {unreadCount > 0 ? `${unreadCount} unread updates from your planner, friends, and revision queue.` : "You are caught up."}
          </p>
        </div>
        <button className="secondary" onClick={markAllRead} disabled={unreadCount === 0}>
          <LakshyaIcon name="check" size={14} /> Mark all read
        </button>
      </div>

      {!uid && !loading && (
        <section className="notice-card">
          <div>
            <strong>Sign in for live alerts.</strong>
            <p>Friend requests, study streak reminders, and revision updates appear here when signed in.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}

      <section className="card-list">
        {loading ? (
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="bell" size={20} />
            </div>
            <div>
              <h3>Checking updates...</h3>
              <p className="muted">Syncing planner tasks, friend requests, and revision cues.</p>
            </div>
          </div>
        ) : allItems.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="bell" size={20} />
            </div>
            <div>
              <h3>No new notifications</h3>
              <p className="muted">When you schedule study sessions, get friend requests, or complete practice sets, alerts show here.</p>
            </div>
            <Link className="secondary" href="/planner" style={{ marginLeft: "auto" }}>
              Open planner
            </Link>
          </div>
        ) : (
          allItems.map((item) => {
            const isRead = readIds.includes(item.id);
            return (
              <div
                className="person-card"
                key={item.id}
                style={{ opacity: isRead ? 0.65 : 1 }}
                onClick={() => markOneRead(item.id)}
              >
                <div className="person-info">
                  <div className="avatar">
                    <LakshyaIcon name={item.icon} size={18} />
                  </div>
                  <div>
                    <strong>
                      {item.title}
                      {!isRead && (
                        <span className="tag active-tag" style={{ marginLeft: 8 }}>
                          New
                        </span>
                      )}
                    </strong>
                    <small>{item.text}</small>
                  </div>
                </div>
                <span className="muted tabular-nums" style={{ fontSize: 12 }}>
                  {item.time}
                </span>
                <Link className="secondary" href={item.href}>
                  Open <LakshyaIcon name="arrow-right" size={13} />
                </Link>
              </div>
            );
          })
        )}
      </section>
    </main>
  );
}
