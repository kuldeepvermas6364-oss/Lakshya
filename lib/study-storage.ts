import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "./firebase";
import { OperationType, handleFirestoreError } from "./firebase-errors";

export type SavedQuizRecord = {
  id: string;
  subject?: string;
  chapter?: string;
  topic?: string;
  language?: string;
  difficulty?: string;
  questions?: unknown[];
  durationMinutes?: number;
  createdAt?: number;
  savedAt?: number;
};

export type ChapterWorkspaceItem = {
  id: string;
  workspaceKey: string;
  category: string;
  text: string;
  createdAt: number;
};

export async function saveStudySession(uid: string, subjectId: string, minutes: number) {
  if (!uid || minutes <= 0) throw new Error("Invalid study session");
  try {
    return await addDoc(collection(db, "users", uid, "studySessions"), {
      subjectId,
      minutes,
      createdAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/studySessions`);
  }
}

export async function savePracticeAttempt(
  uid: string,
  data: { subject: string; chapter: string; topic?: string; correct: boolean },
) {
  if (!uid) throw new Error("Sign in required");
  try {
    return await addDoc(collection(db, "users", uid, "practiceAttempts"), {
      ...data,
      createdAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/practiceAttempts`);
  }
}

export async function saveSavedQuiz(
  uid: string,
  quiz: {
    id: string;
    subject: string;
    chapter: string;
    topic: string;
    language: string;
    difficulty: string;
    questions: unknown[];
    durationMinutes: number;
    createdAt: number;
  },
) {
  if (!uid || !quiz.id) throw new Error("Sign in required");
  const quizRef = doc(db, "users", uid, "savedQuizzes", quiz.id);
  try {
    await setDoc(quizRef, { ...quiz, savedAt: Date.now() });
    return quizRef;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/savedQuizzes/${quiz.id}`);
  }
}

export async function listSavedQuizzes(uid: string): Promise<SavedQuizRecord[]> {
  if (!uid) throw new Error("Sign in required");
  try {
    const snap = await getDocs(
      query(collection(db, "users", uid, "savedQuizzes"), orderBy("createdAt", "desc")),
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedQuizRecord, "id">) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/savedQuizzes`);
  }
}

export async function savePlannerTask(
  uid: string,
  task: {
    title: string;
    subjectId?: string;
    date: string;
    time?: string;
    durationMinutes: number;
    completed?: boolean;
  },
) {
  if (!uid || !task.title.trim()) throw new Error("Invalid planner task");
  const now = Date.now();
  try {
    return await addDoc(collection(db, "users", uid, "plannerTasks"), {
      ...task,
      completed: Boolean(task.completed),
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/plannerTasks`);
  }
}

export async function updatePlannerTask(
  uid: string,
  taskId: string,
  data: {
    completed?: boolean;
    title?: string;
    subjectId?: string;
    date?: string;
    time?: string;
    durationMinutes?: number;
  },
) {
  if (!uid || !taskId) throw new Error("Invalid planner task");
  try {
    await updateDoc(doc(db, "users", uid, "plannerTasks", taskId), {
      ...data,
      updatedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/plannerTasks/${taskId}`);
  }
}

export async function deletePlannerTask(uid: string, taskId: string) {
  if (!uid || !taskId) throw new Error("Invalid planner task");
  try {
    await deleteDoc(doc(db, "users", uid, "plannerTasks", taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/plannerTasks/${taskId}`);
  }
}

export async function updateChapterProgress(uid: string, chapterId: string, progress: number) {
  if (!uid || !chapterId) throw new Error("Sign in required");
  const safe = Math.max(0, Math.min(100, Math.round(progress)));
  try {
    await setDoc(
      doc(db, "users", uid, "chapterProgress", chapterId),
      { progress: safe, updatedAt: Date.now() },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/chapterProgress/${chapterId}`);
  }
}

export function subscribeToChapterProgress(
  uid: string,
  onData: (progress: Record<string, number>) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    collection(db, "users", uid, "chapterProgress"),
    (snap) => {
      const next: Record<string, number> = {};
      snap.docs.forEach((d) => {
        const val = d.data() as { progress?: number };
        next[d.id] = Math.max(0, Math.min(100, Number(val?.progress ?? 0) || 0));
      });
      onData(next);
    },
    (err) => onError?.(err),
  );
}

export async function updateStudyProfile(uid: string, data: Record<string, unknown>) {
  const safeData: Record<string, unknown> = { ...data, updatedAt: Date.now() };
  delete safeData.role;
  delete safeData.suspended;
  delete safeData.proAccess;
  try {
    await setDoc(doc(db, "users", uid), safeData, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveStudyNote(uid: string, note: { title: string; content: string; subject?: string }) {
  if (!uid || !note.title.trim()) throw new Error("Invalid note");
  const now = Date.now();
  try {
    return await addDoc(collection(db, "users", uid, "notes"), {
      title: note.title.trim(),
      content: note.content,
      subject: note.subject || "General",
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/notes`);
  }
}

export function subscribeToChapterWorkspaceItems(
  uid: string,
  workspaceKey: string,
  onData: (items: ChapterWorkspaceItem[]) => void,
  onError?: (error: Error) => void,
) {
  return onSnapshot(
    query(collection(db, "users", uid, "chapterWorkspace"), where("workspaceKey", "==", workspaceKey)),
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data() as Partial<ChapterWorkspaceItem>;
          return {
            id: d.id,
            workspaceKey: String(data.workspaceKey || workspaceKey),
            category: String(data.category || ""),
            text: String(data.text || ""),
            createdAt: Number(data.createdAt || 0),
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onData(items);
    },
    (err) => onError?.(err),
  );
}

export async function saveChapterWorkspaceItem(
  uid: string,
  workspaceKey: string,
  category: string,
  text: string,
) {
  if (!uid) throw new Error("Sign in required");
  const clean = text.trim();
  if (!clean) throw new Error("Cannot save empty item");
  try {
    return await addDoc(collection(db, "users", uid, "chapterWorkspace"), {
      workspaceKey,
      category,
      text: clean,
      createdAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/chapterWorkspace`);
  }
}

export async function deleteChapterWorkspaceItem(uid: string, itemId: string) {
  if (!uid || !itemId) throw new Error("Invalid workspace item");
  try {
    await deleteDoc(doc(db, "users", uid, "chapterWorkspace", itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/chapterWorkspace/${itemId}`);
  }
}
