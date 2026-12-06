"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";
import type { CommunityRecord } from "@/lib/community-storage";

const CATEGORIES = ["All", "Physics", "Chemistry", "Mathematics", "JEE & NEET", "Boards", "General"];

export default function GroupsPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [groups, setGroups] = useState<CommunityRecord[]>([]);
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [groupCategory, setGroupCategory] = useState("Physics");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let stopAuth = () => {};
    (async () => {
      try {
        const [{ auth }, { onAuthStateChanged }] = await Promise.all([import("@/lib/firebase"), import("firebase/auth")]);
        if (!active) return;
        stopAuth = onAuthStateChanged(auth, (user) => {
          if (active) setUid(user?.uid ?? null);
        });
      } catch {
        // guest fallback
      }
    })();
    return () => {
      active = false;
      stopAuth();
    };
  }, []);

  const loadGroups = useCallback(async (selectedCategory: string, userId?: string | null) => {
    setLoading(true);
    setError("");
    try {
      const { listCommunities } = await import("@/lib/community-storage");
      const list = await listCommunities(selectedCategory, 50, userId || undefined);
      setGroups(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load study groups.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGroups(category, uid);
  }, [category, uid, loadGroups]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!uid || !name.trim()) return;
    setCreating(true);
    setError("");
    try {
      const { createCommunity } = await import("@/lib/community-storage");
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      await createCommunity(uid, {
        name: name.trim(),
        slug: slug || `group-${Date.now()}`,
        category: groupCategory,
        description: description.trim() || `${groupCategory} peer study circle on Lakshya.`,
        type: "public",
      });
      setName("");
      setDescription("");
      setShowCreate(false);
      await loadGroups(category, uid);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create group.");
    } finally {
      setCreating(false);
    }
  }

  async function toggleMembership(group: CommunityRecord) {
    if (!uid) {
      setError("Sign in to join or leave study groups.");
      return;
    }
    setBusyId(group.id);
    setError("");
    try {
      const { joinCommunity, leaveCommunity } = await import("@/lib/community-storage");
      if (group.isMember) {
        await leaveCommunity(group.id, uid);
      } else {
        await joinCommunity(group.id, uid);
      }
      await loadGroups(category, uid);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Membership update failed.");
    } finally {
      setBusyId("");
    }
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter(
      (g) => !q || g.name.toLowerCase().includes(q) || (g.description || "").toLowerCase().includes(q) || (g.category || "").toLowerCase().includes(q),
    );
  }, [groups, search]);

  return (
    <main className="simple-page">
      <div className="simple-head">
        <div>
          <p className="eyebrow">LEARN TOGETHER</p>
          <h1>Study Groups</h1>
          <p className="muted">Join real peer study circles or start a focused subject group with friends.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="primary" onClick={() => setShowCreate((v) => !v)} disabled={!uid}>
            <LakshyaIcon name="plus" size={14} /> {showCreate ? "Close" : "Create group"}
          </button>
          <Link className="secondary" href="/community">
            <LakshyaIcon name="users" size={14} /> Open community
          </Link>
        </div>
      </div>

      {!uid && (
        <section className="notice-card">
          <div>
            <strong>Sign in to create or join groups.</strong>
            <p>You can browse existing groups below, or sign in to participate.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}
      {error && <div className="practice-error">{error}</div>}

      {showCreate && uid && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={handleCreate}>
          <div className="panel-head">
            <div>
              <p className="eyebrow">NEW STUDY CIRCLE</p>
              <h2>Create a study group</h2>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 12 }}>
            <label className="lk-field">
              <span>Group Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Class 12 Electrostatics Circle" required />
            </label>
            <label className="lk-field">
              <span>Category</span>
              <select value={groupCategory} onChange={(e) => setGroupCategory(e.target.value)}>
                {CATEGORIES.filter((c) => c !== "All").map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="lk-field">
            <span>Description</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What chapters, PYQs, or daily check-ins will this group focus on?"
            />
          </label>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="submit" className="primary" disabled={creating}>
              <LakshyaIcon name="save" size={14} /> {creating ? "Creating..." : "Create study group"}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <div className="community-search" style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px" }}>
          <LakshyaIcon name="search" size={15} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search study groups..."
            style={{ flex: 1, border: 0, background: "transparent", padding: "10px 0", outline: "none" }}
          />
        </div>
      </div>

      <div className="lk-tabs">
        {CATEGORIES.map((c) => (
          <button key={c} className={`lk-tab ${category === c ? "active" : ""}`} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>

      {loading ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="groups" size={20} />
            </div>
            <div>
              <h3>Loading study groups...</h3>
              <p className="muted">Fetching communities from Firebase.</p>
            </div>
          </div>
        </section>
      ) : visible.length === 0 ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="groups" size={20} />
            </div>
            <div>
              <h3>No study groups in this filter yet</h3>
              <p className="muted">Create the first group for this subject or explore discussions in Community.</p>
            </div>
            {uid && (
              <button className="primary" style={{ marginLeft: "auto" }} onClick={() => setShowCreate(true)}>
                <LakshyaIcon name="plus" size={14} /> Create group
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className="subject-grid">
          {visible.map((g) => (
            <article className="subject" key={g.id}>
              <div className="subject-top">
                <div className="subject-icon">
                  <LakshyaIcon name="groups" size={18} />
                </div>
                <span className="tag">{g.category || "Study"}</span>
              </div>
              <h3>{g.name}</h3>
              <small className="tabular-nums">{g.memberCount} {g.memberCount === 1 ? "member" : "members"}</small>
              <p className="muted" style={{ margin: "10px 0 0" }}>
                {g.description || "Peer study circle on Lakshya."}
              </p>
              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                <button
                  className={g.isMember ? "secondary" : "primary"}
                  disabled={busyId === g.id}
                  onClick={() => toggleMembership(g)}
                >
                  <LakshyaIcon name={g.isMember ? "check" : "plus"} size={14} />
                  {busyId === g.id ? "Updating..." : g.isMember ? "Joined" : "Join group"}
                </button>
                <Link className="secondary" href="/community">
                  Feed
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
