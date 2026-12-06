"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";

type NoteItem = {
  id: string;
  title: string;
  subject: string;
  content: string;
  updatedAt: number;
};

const GUEST_NOTES_KEY = "lakshya_guest_notes_v1";
const SUBJECTS = ["All", "Physics", "Chemistry", "Mathematics", "English", "Hindi", "General"];

function readGuestNotes(): NoteItem[] {
  try {
    const raw = localStorage.getItem(GUEST_NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestNotes(notes: NoteItem[]) {
  try {
    localStorage.setItem(GUEST_NOTES_KEY, JSON.stringify(notes));
  } catch {
    // ignore storage quota errors
  }
}

export default function NotesPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterSubject, setFilterSubject] = useState("All");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("Physics");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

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
            setUid(user?.uid ?? null);
            if (!user) {
              setNotes(readGuestNotes());
              setLoading(false);
            }
          },
          () => {
            if (active) {
              setNotes(readGuestNotes());
              setLoading(false);
            }
          },
        );
      } catch {
        if (active) {
          setNotes(readGuestNotes());
          setLoading(false);
        }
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
    let stopDb = () => {};
    setLoading(true);
    (async () => {
      try {
        const [{ db }, { collection, limit, onSnapshot, query }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/firestore"),
        ]);
        if (!active) return;
        stopDb = onSnapshot(
          query(collection(db, "users", uid, "notes"), limit(150)),
          (snap) => {
            if (!active) return;
            const list = snap.docs
              .map((d) => {
                const item = d.data() as Partial<NoteItem>;
                return {
                  id: d.id,
                  title: String(item.title ?? "Untitled note"),
                  subject: String(item.subject ?? "General"),
                  content: String(item.content ?? ""),
                  updatedAt: Number(item.updatedAt ?? Date.now()),
                };
              })
              .sort((a, b) => b.updatedAt - a.updatedAt);
            setNotes(list);
            setLoading(false);
          },
          (err) => {
            if (active) {
              setError(err.message);
              setLoading(false);
            }
          },
        );
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load notes.");
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
      stopDb();
    };
  }, [uid]);

  function openNew() {
    setEditingId(null);
    setTitle("");
    setSubject("Physics");
    setContent("");
    setEditorOpen(true);
  }

  function openEdit(note: NoteItem) {
    setEditingId(note.id);
    setTitle(note.title);
    setSubject(note.subject || "General");
    setContent(note.content);
    setEditorOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setError("");
    const now = Date.now();
    try {
      if (uid) {
        const [{ db }, { doc, updateDoc }, { saveStudyNote }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/firestore"),
          import("@/lib/study-storage"),
        ]);
        if (editingId) {
          await updateDoc(doc(db, "users", uid, "notes", editingId), {
            title: title.trim(),
            subject,
            content: content.trim(),
            updatedAt: now,
          });
        } else {
          await saveStudyNote(uid, { title: title.trim(), subject, content: content.trim() });
        }
      } else {
        const next = editingId
          ? notes.map((n) => (n.id === editingId ? { ...n, title: title.trim(), subject, content: content.trim(), updatedAt: now } : n))
          : [{ id: `note-${now}`, title: title.trim(), subject, content: content.trim(), updatedAt: now }, ...notes];
        setNotes(next);
        writeGuestNotes(next);
      }
      setEditorOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(noteId: string) {
    try {
      if (uid) {
        const [{ db }, { deleteDoc, doc }] = await Promise.all([import("@/lib/firebase"), import("firebase/firestore")]);
        await deleteDoc(doc(db, "users", uid, "notes", noteId));
      } else {
        const next = notes.filter((n) => n.id !== noteId);
        setNotes(next);
        writeGuestNotes(next);
      }
      if (editingId === noteId) setEditorOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete note.");
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((note) => {
      const subjectOk = filterSubject === "All" || note.subject.toLowerCase() === filterSubject.toLowerCase();
      const queryOk = !q || note.title.toLowerCase().includes(q) || note.content.toLowerCase().includes(q) || note.subject.toLowerCase().includes(q);
      return subjectOk && queryOk;
    });
  }, [notes, search, filterSubject]);

  return (
    <main className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">YOUR KNOWLEDGE BASE</p>
          <h1>Notes</h1>
          <p className="muted">Keep formula sheets, chapter summaries, and quick revision notes in one place.</p>
        </div>
        <button className="primary" onClick={openNew}>
          <LakshyaIcon name="note" size={15} /> New note
        </button>
      </div>

      {!uid && !loading && (
        <section className="notice-card">
          <div>
            <strong>Saving notes on this device.</strong>
            <p>Sign in to sync your revision notes to Firebase across all devices.</p>
          </div>
          <Link className="primary" href="/auth">
            Sign in
          </Link>
        </section>
      )}
      {error && <div className="practice-error">{error}</div>}

      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
        <div className="community-search" style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px" }}>
          <LakshyaIcon name="search" size={15} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your notes by title, formula, or topic..."
            style={{ flex: 1, border: 0, background: "transparent", padding: "10px 0", outline: "none" }}
          />
        </div>
      </div>

      <div className="lk-tabs">
        {SUBJECTS.map((s) => (
          <button key={s} className={`lk-tab ${filterSubject === s ? "active" : ""}`} onClick={() => setFilterSubject(s)}>
            {s}
          </button>
        ))}
      </div>

      {loading ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="note" size={20} />
            </div>
            <div>
              <h3>Loading your notes...</h3>
              <p className="muted">Syncing your saved sheets.</p>
            </div>
          </div>
        </section>
      ) : filtered.length === 0 ? (
        <section className="panel">
          <div className="empty-state">
            <div className="empty-icon">
              <LakshyaIcon name="file" size={20} />
            </div>
            <div>
              <h3>{notes.length === 0 ? "No notes saved yet" : "No matching notes"}</h3>
              <p className="muted">
                {notes.length === 0
                  ? "Create your first formula sheet or chapter note to review faster before tests."
                  : "Try clearing the search query or switching the subject filter."}
              </p>
            </div>
            <button className="primary" style={{ marginLeft: "auto" }} onClick={openNew}>
              <LakshyaIcon name="plus" size={14} /> Create note
            </button>
          </div>
        </section>
      ) : (
        <div className="subject-grid" style={{ marginTop: 14 }}>
          {filtered.map((n) => (
            <article className="subject" key={n.id}>
              <div className="subject-top">
                <div className="subject-icon">
                  <LakshyaIcon name="file" size={18} />
                </div>
                <span className="tag">{n.subject}</span>
              </div>
              <h3>{n.title}</h3>
              <small>
                Updated {new Date(n.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
              </small>
              <p className="muted" style={{ margin: "10px 0 0", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {n.content || "Empty note — click Open note to write details."}
              </p>
              <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
                <button className="secondary" onClick={() => openEdit(n)}>
                  Open note <LakshyaIcon name="arrow-right" size={13} />
                </button>
                <button className="secondary" onClick={() => handleDelete(n.id)} aria-label={`Delete ${n.title}`} style={{ marginLeft: "auto" }}>
                  <LakshyaIcon name="trash" size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editorOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={editingId ? "Edit note" : "New note"}>
          <form className="modal-card" onSubmit={handleSave}>
            <div className="panel-head">
              <div>
                <p className="eyebrow">{editingId ? "EDIT NOTE" : "NEW NOTE"}</p>
                <h2>{editingId ? "Update study note" : "Create study note"}</h2>
              </div>
              <button type="button" className="secondary" onClick={() => setEditorOpen(false)}>
                <LakshyaIcon name="close" size={15} />
              </button>
            </div>
            <label className="lk-field">
              <span>Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Electrostatics — Gauss Law Formula Sheet" required />
            </label>
            <label className="lk-field">
              <span>Subject</span>
              <select value={subject} onChange={(e) => setSubject(e.target.value)}>
                {SUBJECTS.filter((s) => s !== "All").map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="lk-field">
              <span>Notes & Key Formulas</span>
              <textarea
                rows={8}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write formulas, key definitions, exceptions, or quick revision bullets..."
              />
            </label>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 14 }}>
              {editingId ? (
                <button type="button" className="secondary" onClick={() => handleDelete(editingId)}>
                  <LakshyaIcon name="trash" size={14} /> Delete
                </button>
              ) : (
                <span />
              )}
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="secondary" onClick={() => setEditorOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary" disabled={saving}>
                  <LakshyaIcon name="save" size={14} /> {saving ? "Saving..." : "Save note"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
