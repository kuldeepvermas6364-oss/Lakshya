import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "./firebase";
import { OperationType, handleFirestoreError } from "./firebase-errors";

export type FriendRequestStatus = "pending" | "accepted" | "declined";

export type FriendRequestRow = {
  id: string;
  fromId?: string;
  toId?: string;
  status?: FriendRequestStatus;
  createdAt?: number;
  respondedAt?: number;
};

export async function sendFriendRequest(fromId: string, toId: string) {
  if (!fromId || !toId || fromId === toId) throw new Error("Invalid friendship request");
  try {
    return await addDoc(collection(db, "friendRequests"), {
      fromId,
      toId,
      status: "pending" satisfies FriendRequestStatus,
      createdAt: Date.now(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, "friendRequests");
  }
}

export async function respondToFriendRequest(
  requestId: string,
  currentUserId: string,
  fromId: string,
  status: Extract<FriendRequestStatus, "accepted" | "declined">,
) {
  if (!requestId || !currentUserId || !fromId) throw new Error("Invalid friendship request");
  try {
    await updateDoc(doc(db, "friendRequests", requestId), {
      status,
      respondedAt: Date.now(),
    });
    if (status === "accepted") {
      const friendshipId = [currentUserId, fromId].sort().join("_");
      await setDoc(doc(db, "friendships", friendshipId), {
        memberIds: [currentUserId, fromId],
        createdAt: Date.now(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `friendRequests/${requestId}`);
  }
}

export async function removeFriend(userId: string, friendId: string) {
  const friendshipId = [userId, friendId].sort().join("_");
  try {
    await deleteDoc(doc(db, "friendships", friendshipId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}

export async function listFriendRequests(userId: string, maxResults = 50) {
  if (!userId) throw new Error("Sign in required");
  try {
    const [incomingSnap, outgoingSnap] = await Promise.all([
      getDocs(query(collection(db, "friendRequests"), where("toId", "==", userId))),
      getDocs(query(collection(db, "friendRequests"), where("fromId", "==", userId))),
    ]);

    const incoming: FriendRequestRow[] = incomingSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestRow, "id">) }))
      .filter((item) => item.status === "pending")
      .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0))
      .slice(0, maxResults);

    const outgoing: FriendRequestRow[] = outgoingSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequestRow, "id">) }))
      .filter((item) => item.status === "pending")
      .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0))
      .slice(0, maxResults);

    return { incoming, outgoing };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "friendRequests");
  }
}

export async function listFriendshipPeerIds(userId: string): Promise<string[]> {
  if (!userId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, "friendships"), where("memberIds", "array-contains", userId)),
    );
    const peerIds = new Set<string>();
    snap.docs.forEach((d) => {
      const data = d.data() as { memberIds?: string[] };
      const members = Array.isArray(data?.memberIds) ? data.memberIds : [];
      members.forEach((m) => {
        if (m && m !== userId) peerIds.add(m);
      });
    });
    return Array.from(peerIds);
  } catch {
    return [];
  }
}
