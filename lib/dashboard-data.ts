import { collection, doc, getDocs, onSnapshot, query, where } from "firebase/firestore";
import { db } from "./firebase";

export type DashboardStats = {
  studySecondsToday?: number;
  questionsSolved?: number;
  currentStreak?: number;
  bestStreak?: number;
  dailyGoalMinutes?: number;
  progressPercent?: number;
};

export type PlannerItem = {
  id: string;
  title: string;
  subjectId?: string;
  date: string;
  time?: string;
  durationMinutes: number;
  completed?: boolean;
};

export function subscribeToDashboard(
  uid: string,
  onData: (data: DashboardStats | null) => void,
  onError?: (e: Error) => void,
) {
  return onSnapshot(
    doc(db, "users", uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      const nested = (d.stats && typeof d.stats === "object" ? d.stats : {}) as DashboardStats;
      onData({
        studySecondsToday: Number(nested.studySecondsToday ?? d.studySecondsToday ?? 0) || 0,
        questionsSolved: Number(nested.questionsSolved ?? d.questionsSolved ?? 0) || 0,
        currentStreak: Number(nested.currentStreak ?? d.currentStreak ?? 0) || 0,
        bestStreak: Number(nested.bestStreak ?? d.bestStreak ?? 0) || 0,
        dailyGoalMinutes:
          Number(nested.dailyGoalMinutes ?? d.dailyGoalMinutes ?? d.dailyStudyMinutes ?? 0) || 0,
        progressPercent: Number(nested.progressPercent ?? d.progressPercent ?? 0) || 0,
      });
    },
    (err) => onError?.(err),
  );
}

export function subscribeToPlanner(
  uid: string,
  date: string,
  onData: (items: PlannerItem[]) => void,
  onError?: (e: Error) => void,
) {
  return onSnapshot(
    query(collection(db, "users", uid, "plannerTasks"), where("date", "==", date)),
    (snap) => {
      const items: PlannerItem[] = snap.docs
        .map((d) => {
          const item = d.data() as Omit<PlannerItem, "id">;
          return {
            id: d.id,
            title: String(item.title ?? ""),
            subjectId: item.subjectId,
            date: String(item.date ?? date),
            time: item.time,
            durationMinutes: Number(item.durationMinutes ?? 60),
            completed: Boolean(item.completed),
          };
        })
        .sort((a, b) => `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`))
        .slice(0, 100);
      onData(items);
    },
    (err) => onError?.(err),
  );
}

export async function getStudyTotals(uid: string, since: Date) {
  const snap = await getDocs(
    query(collection(db, "users", uid, "studySessions"), where("createdAt", ">=", since.getTime())),
  );
  return snap.docs.reduce((total, d) => {
    const item = d.data() as { minutes?: number };
    return total + Math.max(0, Number(item.minutes) || 0) * 60;
  }, 0);
}

export async function getPracticeCount(uid: string, since: Date) {
  const snap = await getDocs(
    query(collection(db, "users", uid, "practiceAttempts"), where("createdAt", ">=", since.getTime())),
  );
  return snap.size;
}
