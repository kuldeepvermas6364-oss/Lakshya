"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, getDocs, limit, query } from "firebase/firestore";
import { get, ref } from "firebase/database";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db, realtimeDb } from "@/lib/firebase";
import { listFriendRequests, removeFriend, respondToFriendRequest, sendFriendRequest } from "@/lib/social-graph";
import { LakshyaIcon } from "../components/lakshya-icon";

type Person = { uid: string; name: string; handle: string; photoURL?: string };
type IncomingReq = { id: string; fromId: string; person?: Person };

export default function FriendsPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [incoming, setIncoming] = useState<IncomingReq[]>([]);
  const [outgoingIds, setOutgoingIds] = useState<string[]>([]);
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => onAuthStateChanged(auth, (user) => setUserId(user?.uid ?? null)), []);

  const loadSocialGraph = useCallback(async (uid: string) => {
    setLoading(true);
    setError("");
    try {
      const [usersSnap, reqs, friendshipsSnap] = await Promise.all([
        getDocs(query(collection(db, "users"), limit(50))),
        listFriendRequests(uid, 50).catch(() => ({ incoming: [], outgoing: [] })),
        get(ref(realtimeDb, "friendships")).catch(() => null),
      ]);

      const allPeople: Person[] = usersSnap.docs
        .map((d) => {
          const x = d.data();
          return {
            uid: d.id,
            name: String(x.displayName || x.name || "Lakshya Student"),
            handle: x.username
              ? `@${x.username}`
              : x.email
                ? `@${String(x.email).split("@")[0]}`
                : "@student",
            photoURL: typeof x.photoURL === "string" ? x.photoURL : undefined,
          };
        })
        .filter((p) => p.uid !== uid);

      const byUid = new Map(allPeople.map((p) => [p.uid, p]));

      const myFriendIds: string[] = [];
      if (friendshipsSnap?.exists()) {
        const raw = friendshipsSnap.val() as Record<string, { memberIds?: string[] }>;
        Object.values(raw).forEach((row) => {
          const members = Array.isArray(row?.memberIds) ? row.memberIds : [];
          if (members.includes(uid)) {
            const other = members.find((m) => m !== uid);
            if (other) myFriendIds.push(other);
          }
        });
      }

      setPeople(allPeople);
      setFriendIds(Array.from(new Set(myFriendIds)));
      setOutgoingIds(reqs.outgoing.map((r) => r.fromId && r.toId ? r.toId : "").filter(Boolean));
      setIncoming(
        reqs.incoming
          .filter((r) => Boolean(r.fromId))
          .map((r) => ({ id: r.id, fromId: r.fromId!, person: byUid.get(r.fromId!) })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load friends.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }
    void loadSocialGraph(userId);
  }, [userId, loadSocialGraph]);

  async function addFriend(targetUid: string) {
    if (!userId) return;
    setBusyId(targetUid);
    try {
      await sendFriendRequest(userId, targetUid);
      setOutgoingIds((x) => [...x, targetUid]);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setBusyId("");
    }
  }

  async function handleRespond(req: IncomingReq, status: "accepted" | "declined") {
    if (!userId) return;
    setBusyId(req.id);
    try {
      await respondToFriendRequest(req.id, userId, req.fromId, status);
      setIncoming((prev) => prev.filter((item) => item.id !== req.id));
      if (status === "accepted") {
        setFriendIds((prev) => Array.from(new Set([...prev, req.fromId])));
      }
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not respond to request.");
    } finally {
      setBusyId("");
    }
  }

  async function handleRemoveFriend(friendUid: string) {
    if (!userId) return;
    setBusyId(friendUid);
    try {
      await removeFriend(userId, friendUid);
      setFriendIds((prev) => prev.filter((id) => id !== friendUid));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove friend.");
    } finally {
      setBusyId("");
    }
  }

  const connectedFriends = useMemo(
    () => people.filter((p) => friendIds.includes(p.uid)),
    [people, friendIds],
  );

  const discoverPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    return people
      .filter((p) => !friendIds.includes(p.uid))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q));
  }, [people, friendIds, search]);

  return (
    <main className="simple-page">
      <header className="simple-head">
        <div>
          <p className="eyebrow">YOUR NETWORK</p>
          <h1>Friends</h1>
          <p className="muted">Connect with classmates, accept requests, and jump straight into study chat.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="secondary" href="/messages">
            <LakshyaIcon name="message" size={14} /> Messages
          </Link>
          <Link className="secondary" href="/community">
            <LakshyaIcon name="users" size={14} /> Community
          </Link>
        </div>
      </header>

      {!userId && !loading && (
        <section className="notice-card">
          <div>
            <strong>Sign in to connect with learners.</strong>
            <p>Friend requests, direct study messages, and study partner links require an account.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}

      {error && <div className="practice-error">{error}</div>}

      {userId && incoming.length > 0 && (
        <section className="card-list" style={{ marginBottom: 16 }}>
          <div className="section-title" style={{ marginTop: 0 }}>
            <h2>Incoming friend requests</h2>
            <span className="tag active-tag tabular-nums">{incoming.length}</span>
          </div>
          {incoming.map((req) => {
            const person = req.person;
            const name = person?.name || "Lakshya Student";
            return (
              <article className="person-card" key={req.id}>
                <div className="person-info">
                  <div className="avatar large">{name[0]?.toUpperCase() || "S"}</div>
                  <div>
                    <strong>{name}</strong>
                    <small>{person?.handle || "@student"}</small>
                  </div>
                </div>
                <div className="person-actions" style={{ display: "flex", gap: 8 }}>
                  <button className="primary" disabled={busyId === req.id} onClick={() => handleRespond(req, "accepted")}>
                    <LakshyaIcon name="check" size={14} /> Accept
                  </button>
                  <button className="secondary" disabled={busyId === req.id} onClick={() => handleRespond(req, "declined")}>
                    Decline
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {userId && connectedFriends.length > 0 && (
        <section className="card-list" style={{ marginBottom: 16 }}>
          <div className="section-title" style={{ marginTop: 0 }}>
            <h2>Your study friends</h2>
            <span className="tag tabular-nums">{connectedFriends.length} connected</span>
          </div>
          {connectedFriends.map((p) => (
            <article className="person-card" key={p.uid}>
              <div className="person-info">
                <div className="avatar large">{p.name[0]?.toUpperCase() || "S"}</div>
                <div>
                  <strong>{p.name}</strong>
                  <small>{p.handle}</small>
                </div>
              </div>
              <div className="person-actions" style={{ display: "flex", gap: 8 }}>
                <Link className="primary" href={`/messages?uid=${encodeURIComponent(p.uid)}`}>
                  <LakshyaIcon name="message" size={14} /> Message
                </Link>
                <Link className="secondary" href={`/profile?uid=${encodeURIComponent(p.uid)}`}>
                  Profile
                </Link>
                <button
                  className="secondary"
                  disabled={busyId === p.uid}
                  onClick={() => handleRemoveFriend(p.uid)}
                  aria-label={`Remove ${p.name}`}
                >
                  <LakshyaIcon name="trash" size={14} />
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      <section className="card-list">
        <div className="section-title" style={{ marginTop: 0, flexWrap: "wrap" }}>
          <h2>Discover learners</h2>
          <input
            className="community-search"
            style={{ maxWidth: 260, padding: "8px 12px" }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or @handle..."
          />
        </div>
        {loading ? (
          <p className="muted">Loading learners...</p>
        ) : !userId ? (
          <p className="muted">Sign in to discover students and send friend requests.</p>
        ) : discoverPeople.length === 0 ? (
          <p className="muted">No matching learners found.</p>
        ) : (
          discoverPeople.map((p) => {
            const isSent = outgoingIds.includes(p.uid);
            return (
              <article className="person-card" key={p.uid}>
                <div className="person-info">
                  <div className="avatar large">{p.name[0]?.toUpperCase() || "S"}</div>
                  <div>
                    <strong>{p.name}</strong>
                    <small>{p.handle}</small>
                  </div>
                </div>
                <div className="person-actions" style={{ display: "flex", gap: 8 }}>
                  <Link className="secondary" href={`/profile?uid=${encodeURIComponent(p.uid)}`}>
                    Profile
                  </Link>
                  <button className="primary" disabled={isSent || busyId === p.uid} onClick={() => addFriend(p.uid)}>
                    <LakshyaIcon name={isSent ? "check" : "user-plus"} size={14} />
                    {isSent ? "Request sent" : "Add friend"}
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>

      <section className="safety-box">
        <div className="subject-icon">
          <LakshyaIcon name="shield" size={20} />
        </div>
        <div>
          <strong>Study-safe networking</strong>
          <span>Only real student accounts registered in Firebase appear here. Never share passwords or OTPs.</span>
        </div>
      </section>
    </main>
  );
}
