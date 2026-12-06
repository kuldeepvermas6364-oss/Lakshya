import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { OperationType, handleFirestoreError } from "./firebase-errors";

export async function ensureConversation(userId: string, otherUserId: string) {
  if (!userId || !otherUserId || userId === otherUserId) throw new Error("Invalid conversation");
  const id = [userId, otherUserId].sort().join("_");
  const conversationRef = doc(db, "conversations", id);
  try {
    const snapshot = await getDoc(conversationRef);
    if (!snapshot.exists()) {
      const now = Date.now();
      await setDoc(conversationRef, {
        memberIds: [userId, otherUserId],
        createdAt: now,
        updatedAt: now,
      });
    }
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${id}`);
  }
}
