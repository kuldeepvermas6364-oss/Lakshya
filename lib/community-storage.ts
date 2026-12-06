import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { OperationType, handleFirestoreError } from "./firebase-errors";

export type CommunityRecord = {
  id: string;
  name: string;
  slug: string;
  description?: string;
  tagline?: string;
  category?: string;
  type?: "public" | "private" | "restricted";
  avatarUrl?: string;
  bannerUrl?: string;
  ownerId: string;
  memberCount: number;
  isMember?: boolean;
  createdAt?: number;
};

export async function createCommunity(
  ownerId: string,
  input: Omit<CommunityRecord, "id" | "ownerId" | "memberCount">,
) {
  if (!ownerId || !input.name.trim()) throw new Error("Community name is required");
  const now = Date.now();
  try {
    const communityRef = await addDoc(collection(db, "communities"), {
      ...input,
      name: input.name.trim(),
      ownerId,
      memberCount: 1,
      createdAt: now,
    });
    await setDoc(doc(db, "communities", communityRef.id, "members", ownerId), {
      role: "owner",
      joinedAt: now,
    });
    return communityRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, "communities");
  }
}

export async function listCommunities(category = "All", maxResults = 30, userId?: string) {
  try {
    const snap = await getDocs(query(collection(db, "communities"), limit(Math.max(maxResults, 50))));
    const items = snap.docs
      .map((d) => {
        const item = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          name: String(item.name || "Study Space"),
          slug: String(item.slug || d.id),
          description: typeof item.description === "string" ? item.description : undefined,
          tagline: typeof item.tagline === "string" ? item.tagline : undefined,
          category: typeof item.category === "string" ? item.category : "Study",
          type: (item.type as CommunityRecord["type"]) || "public",
          avatarUrl: typeof item.avatarUrl === "string" ? item.avatarUrl : undefined,
          bannerUrl: typeof item.bannerUrl === "string" ? item.bannerUrl : undefined,
          ownerId: String(item.ownerId || ""),
          memberCount: Math.max(1, Number(item.memberCount ?? 1) || 1),
          createdAt: Number(item.createdAt ?? 0),
          isMember: false as boolean,
        };
      })
      .filter((item) => category === "All" || item.category === category)
      .sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0))
      .slice(0, maxResults);

    if (userId && items.length > 0) {
      const checks = await Promise.all(
        items.map((item) =>
          getDoc(doc(db, "communities", item.id, "members", userId))
            .then((s) => s.exists())
            .catch(() => false),
        ),
      );
      items.forEach((item, idx) => {
        item.isMember = checks[idx] || item.ownerId === userId;
      });
    }

    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, "communities");
  }
}

export async function joinCommunity(communityId: string, userId: string) {
  if (!communityId || !userId) throw new Error("Invalid community membership");
  const commRef = doc(db, "communities", communityId);
  const commSnap = await getDoc(commRef);
  if (!commSnap.exists()) throw new Error("Community not found");

  try {
    await setDoc(
      doc(db, "communities", communityId, "members", userId),
      { role: "member", joinedAt: Date.now() },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `communities/${communityId}/members/${userId}`);
  }
}

export async function leaveCommunity(communityId: string, userId: string) {
  if (!communityId || !userId) throw new Error("Invalid community membership");
  try {
    await deleteDoc(doc(db, "communities", communityId, "members", userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communities/${communityId}/members/${userId}`);
  }
}

export function subscribeToCommunity(
  communityId: string,
  callback: (value: CommunityRecord | null) => void,
) {
  return onSnapshot(doc(db, "communities", communityId), (snap) => {
    callback(snap.exists() ? ({ id: snap.id, ...snap.data() } as CommunityRecord) : null);
  });
}
