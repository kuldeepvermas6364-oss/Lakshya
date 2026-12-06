import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  type Timestamp,
} from "firebase/firestore";
import { db } from "./firebase";
import { OperationType, handleFirestoreError } from "./firebase-errors";

export type RealtimeMessage = {
  id: string;
  senderId: string;
  text: string;
  createdAt: number | object | null;
  editedAt?: number | object | null;
};

function toMillis(value: unknown): number {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && "toMillis" in value) {
    return (value as Timestamp).toMillis();
  }
  return 0;
}

export function subscribeToRealtimeMessages(
  conversationId: string,
  onChange: (messages: RealtimeMessage[]) => void,
) {
  const q = query(
    collection(db, "conversations", conversationId, "messages"),
    orderBy("createdAt", "asc"),
  );
  return onSnapshot(q, (snapshot) => {
    const messages: RealtimeMessage[] = snapshot.docs
      .map((d) => {
        const msg = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          senderId: String(msg.senderId || ""),
          text: String(msg.text || ""),
          createdAt: toMillis(msg.createdAt),
          editedAt: msg.editedAt ? toMillis(msg.editedAt) : null,
        };
      })
      .sort((a, b) => Number(a.createdAt ?? 0) - Number(b.createdAt ?? 0));
    onChange(messages);
  });
}

export async function sendRealtimeMessage(
  conversationId: string,
  senderId: string,
  text: string,
) {
  const clean = text.trim();
  if (!clean) return null;

  try {
    const now = Date.now();
    const docRef = await addDoc(collection(db, "conversations", conversationId, "messages"), {
      senderId,
      text: clean,
      createdAt: now,
    });
    await updateDoc(doc(db, "conversations", conversationId), { updatedAt: now }).catch(() => null);
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${conversationId}/messages`);
  }
}

export async function editRealtimeMessage(
  conversationId: string,
  messageId: string,
  text: string,
) {
  const clean = text.trim();
  if (!clean) return;
  try {
    await updateDoc(doc(db, "conversations", conversationId, "messages", messageId), {
      text: clean,
      editedAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}/messages/${messageId}`);
  }
}
