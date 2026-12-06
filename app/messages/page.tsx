"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";
import type { RealtimeMessage } from "@/lib/rtdb-chat";

type Contact = {
  uid: string;
  name: string;
  handle: string;
};

export default function MessagesPage() {
  const [myUid, setMyUid] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<RealtimeMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [search, setSearch] = useState("");
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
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
            setMyUid(user?.uid ?? null);
            if (!user) setLoadingContacts(false);
          },
          () => {
            if (active) setLoadingContacts(false);
          },
        );
      } catch {
        if (active) setLoadingContacts(false);
      }
    })();
    return () => {
      active = false;
      stopAuth();
    };
  }, []);

  useEffect(() => {
    if (!myUid) {
      setContacts([]);
      return;
    }
    let active = true;
    setLoadingContacts(true);
    setError("");
    (async () => {
      try {
        const paramUid = new URLSearchParams(window.location.search).get("uid");
        const [{ db, realtimeDb }, { get, ref }, { doc, getDoc, getDocs, collection, limit, query }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/database"),
          import("firebase/firestore"),
        ]);

        const [friendSnap, usersSnap] = await Promise.all([
          get(ref(realtimeDb, "friendships")).catch(() => null),
          getDocs(query(collection(db, "users"), limit(60))).catch(() => null),
        ]);
        if (!active) return;

        const friendSet = new Set<string>();
        if (friendSnap?.exists()) {
          const raw = friendSnap.val() as Record<string, { memberIds?: string[] }>;
          Object.values(raw).forEach((row) => {
            const members = Array.isArray(row?.memberIds) ? row.memberIds : [];
            if (members.includes(myUid)) {
              members.forEach((m) => {
                if (m !== myUid) friendSet.add(m);
              });
            }
          });
        }

        const userMap = new Map<string, Contact>();
        usersSnap?.docs.forEach((d) => {
          const x = d.data();
          userMap.set(d.id, {
            uid: d.id,
            name: String(x.displayName || x.name || "Lakshya Student"),
            handle: x.username ? `@${x.username}` : x.email ? `@${String(x.email).split("@")[0]}` : "@student",
          });
        });

        if (paramUid && paramUid !== myUid && !userMap.has(paramUid)) {
          const extra = await getDoc(doc(db, "users", paramUid)).catch(() => null);
          if (extra?.exists()) {
            const x = extra.data();
            userMap.set(paramUid, {
              uid: paramUid,
              name: String(x.displayName || x.name || "Lakshya Student"),
              handle: x.username ? `@${x.username}` : "@student",
            });
          } else {
            userMap.set(paramUid, { uid: paramUid, name: "Study Partner", handle: "@student" });
          }
        }

        const list: Contact[] = [];
        friendSet.forEach((uid) => {
          const found = userMap.get(uid);
          if (found) list.push(found);
          else list.push({ uid, name: "Study Friend", handle: "@student" });
        });

        if (paramUid && paramUid !== myUid && !list.some((c) => c.uid === paramUid)) {
          const target = userMap.get(paramUid);
          if (target) list.unshift(target);
        }

        setContacts(list);
        if (paramUid && paramUid !== myUid) {
          setSelectedUid(paramUid);
        } else if (list.length > 0 && !selectedUid) {
          setSelectedUid(list[0].uid);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not load conversations.");
      } finally {
        if (active) setLoadingContacts(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [myUid]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!myUid || !selectedUid) {
      setConversationId(null);
      setMessages([]);
      return;
    }
    let active = true;
    let unsub = () => {};
    setLoadingThread(true);
    setError("");
    (async () => {
      try {
        const [{ ensureConversation }, { subscribeToRealtimeMessages }] = await Promise.all([
          import("@/lib/conversations"),
          import("@/lib/rtdb-chat"),
        ]);
        const id = await ensureConversation(myUid, selectedUid);
        if (!active) return;
        setConversationId(id);
        unsub = subscribeToRealtimeMessages(id, (nextMsgs) => {
          if (!active) return;
          setMessages(nextMsgs);
          setLoadingThread(false);
          window.setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
        });
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not open chat.");
          setLoadingThread(false);
        }
      }
    })();
    return () => {
      active = false;
      unsub();
    };
  }, [myUid, selectedUid]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!myUid || !conversationId || !draft.trim()) return;
    setSending(true);
    try {
      const { sendRealtimeMessage } = await import("@/lib/rtdb-chat");
      await sendRealtimeMessage(conversationId, myUid, draft);
      setDraft("");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  async function handleSaveEdit(msgId: string) {
    if (!conversationId || !editText.trim()) return;
    try {
      const { editRealtimeMessage } = await import("@/lib/rtdb-chat");
      await editRealtimeMessage(conversationId, msgId, editText);
      setEditingMsgId(null);
      setEditText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not edit message.");
    }
  }

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => !q || c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q));
  }, [contacts, search]);

  const activeContact = contacts.find((c) => c.uid === selectedUid) || null;

  return (
    <main className="messages-page">
      <header className="simple-head">
        <div>
          <p className="eyebrow">PRIVATE STUDY CHAT</p>
          <h1>Messages</h1>
          <p className="muted">Discuss doubts, share notes, and coordinate study sessions with connected friends.</p>
        </div>
        <Link className="secondary" href="/friends">
          <LakshyaIcon name="users" size={14} /> Find friends
        </Link>
      </header>

      {error && <div className="practice-error">{error}</div>}

      {!myUid && !loadingContacts ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="lock" size={20} />
            </div>
            <div>
              <h3>Sign in to open study messages</h3>
              <p className="muted">Your private 1-to-1 threads stay synced across devices with Firebase Realtime Database.</p>
            </div>
            <Link className="primary" href="/auth" style={{ marginLeft: "auto" }}>
              Sign in
            </Link>
          </div>
        </section>
      ) : loadingContacts ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="message" size={20} />
            </div>
            <div>
              <h3>Loading your conversations...</h3>
              <p className="muted">Fetching connected friends.</p>
            </div>
          </div>
        </section>
      ) : contacts.length === 0 ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="user-plus" size={20} />
            </div>
            <div>
              <h3>No connected friends yet</h3>
              <p className="muted">Connect with classmates on the Friends page to start a real study chat.</p>
            </div>
            <Link className="primary" href="/friends" style={{ marginLeft: "auto" }}>
              Browse friends
            </Link>
          </div>
        </section>
      ) : (
        <section className="chat-layout">
          <aside className="chat-list" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search friends..."
              style={{ width: "100%", borderRadius: 11, padding: "9px 11px", fontSize: 12, marginBottom: 4 }}
            />
            {filteredContacts.map((c) => (
              <button
                key={c.uid}
                className={`chat-row ${selectedUid === c.uid ? "selected" : ""}`}
                onClick={() => setSelectedUid(c.uid)}
              >
                <div className="avatar">{c.name[0]?.toUpperCase() || "S"}</div>
                <div style={{ minWidth: 0 }}>
                  <strong style={{ display: "block", fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {c.name}
                  </strong>
                  <small className="muted" style={{ fontSize: 11 }}>
                    {c.handle}
                  </small>
                </div>
                <LakshyaIcon name="chevron-right" size={14} />
              </button>
            ))}
          </aside>

          <div style={{ display: "flex", flexDirection: "column", minHeight: 520, padding: 16 }}>
            {activeContact ? (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    paddingBottom: 12,
                    borderBottom: "1px solid rgba(105,82,184,.14)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <div className="avatar">{activeContact.name[0]?.toUpperCase() || "S"}</div>
                    <div>
                      <strong style={{ display: "block", fontSize: 15 }}>{activeContact.name}</strong>
                      <small className="muted">{activeContact.handle}</small>
                    </div>
                  </div>
                  <Link className="secondary" href={`/profile?uid=${encodeURIComponent(activeContact.uid)}`} style={{ padding: "7px 11px", fontSize: 11 }}>
                    View profile
                  </Link>
                </div>

                <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, padding: "14px 4px" }}>
                  {loadingThread ? (
                    <p className="muted">Loading messages...</p>
                  ) : messages.length === 0 ? (
                    <div className="empty-state" style={{ margin: "auto" }}>
                      <div className="empty-icon">
                        <LakshyaIcon name="message" size={18} />
                      </div>
                      <div>
                        <h3>Say hello to {activeContact.name}</h3>
                        <p className="muted">Share a topic you are revising or ask a quick doubt.</p>
                      </div>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const mine = msg.senderId === myUid;
                      const ts = typeof msg.createdAt === "number" ? new Date(msg.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
                      return (
                        <div key={msg.id} style={{ display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start" }}>
                          {editingMsgId === msg.id ? (
                            <div style={{ display: "flex", gap: 6, maxWidth: "80%" }}>
                              <input
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                style={{ borderRadius: 10, padding: "7px 10px", fontSize: 12 }}
                              />
                              <button className="primary" type="button" onClick={() => handleSaveEdit(msg.id)} style={{ padding: "6px 10px", fontSize: 11 }}>
                                Save
                              </button>
                              <button className="secondary" type="button" onClick={() => setEditingMsgId(null)} style={{ padding: "6px 10px", fontSize: 11 }}>
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className={`bubble ${mine ? "mine" : "other"}`}>
                              <div>{msg.text}</div>
                              <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 9, opacity: 0.75 }}>
                                <span className="tabular-nums">{ts}</span>
                                {msg.editedAt && <span>(edited)</span>}
                                {mine && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMsgId(msg.id);
                                      setEditText(msg.text);
                                    }}
                                    style={{ background: "transparent", border: 0, color: "inherit", padding: 0, cursor: "pointer", fontSize: 9, textDecoration: "underline" }}
                                  >
                                    edit
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={endRef} />
                </div>

                <form onSubmit={handleSend} style={{ display: "flex", gap: 8, paddingTop: 10, borderTop: "1px solid rgba(105,82,184,.14)" }}>
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activeContact.name}...`}
                    style={{ flex: 1, borderRadius: 12, padding: "11px 13px", fontSize: 13 }}
                  />
                  <button className="primary" type="submit" disabled={sending || !draft.trim()}>
                    <LakshyaIcon name="send" size={14} /> {sending ? "Sending" : "Send"}
                  </button>
                </form>
              </>
            ) : (
              <p className="muted">Select a friend from the list to open a chat.</p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
