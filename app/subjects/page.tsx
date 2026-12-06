"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { LakshyaIcon } from "../components/lakshya-icon";

type CoreSubject = {
  id: string;
  name: string;
  code: string;
  icon: string;
  chapters: string[];
  isCustom?: boolean;
};

const CORE_SUBJECTS: CoreSubject[] = [
  {
    id: "physics",
    name: "Physics",
    code: "PHY",
    icon: "bolt",
    chapters: [
      "Electric Charges & Fields",
      "Electrostatic Potential & Capacitance",
      "Current Electricity",
      "Moving Charges & Magnetism",
      "Magnetism & Matter",
      "Electromagnetic Induction",
      "Alternating Current",
      "Electromagnetic Waves",
      "Ray Optics & Optical Instruments",
      "Wave Optics",
      "Dual Nature of Radiation & Matter",
      "Atoms",
      "Nuclei",
      "Semiconductor Electronics",
    ],
  },
  {
    id: "chemistry",
    name: "Chemistry",
    code: "CHEM",
    icon: "flask",
    chapters: [
      "Solutions",
      "Electrochemistry",
      "Chemical Kinetics",
      "d- and f-Block Elements",
      "Coordination Compounds",
      "Haloalkanes & Haloarenes",
      "Alcohols, Phenols & Ethers",
      "Aldehydes, Ketones & Carboxylic Acids",
      "Amines",
      "Biomolecules",
      "Polymers",
      "Chemistry in Everyday Life",
    ],
  },
  {
    id: "mathematics",
    name: "Mathematics",
    code: "MATH",
    icon: "chart",
    chapters: [
      "Relations & Functions",
      "Inverse Trigonometric Functions",
      "Matrices",
      "Determinants",
      "Continuity & Differentiability",
      "Applications of Derivatives",
      "Integrals",
      "Applications of Integrals",
      "Differential Equations",
      "Vector Algebra",
      "Three Dimensional Geometry",
      "Probability",
    ],
  },
  {
    id: "english",
    name: "English",
    code: "ENG",
    icon: "book",
    chapters: [
      "The Last Lesson",
      "Lost Spring",
      "Deep Water",
      "The Rattrap",
      "Indigo",
      "Poets and Pancakes",
      "The Interview",
      "Going Places",
      "My Mother at Sixty-Six",
      "Keeping Quiet",
      "A Thing of Beauty",
      "The Third Level",
      "The Enemy",
    ],
  },
  {
    id: "hindi",
    name: "Hindi",
    code: "HIN",
    icon: "notebook",
    chapters: [
      "आत्मपरिचय",
      "पतंग",
      "कविता के बहाने",
      "सहर्ष स्वीकारा है",
      "उषा",
      "बादल राग",
      "सिल्वर वैडिंग",
      "जूझ",
      "अतीत में दबे पाँव",
    ],
  },
];

const GUEST_CUSTOM_KEY = "lakshya_custom_subjects_v1";

const chapterId = (subjectName: string, chapter: string) =>
  `${subjectName.toLowerCase()}-${chapter.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

function readGuestCustomSubjects(): CoreSubject[] {
  try {
    const raw = localStorage.getItem(GUEST_CUSTOM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function SubjectsPage() {
  const [uid, setUid] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [customSubjects, setCustomSubjects] = useState<CoreSubject[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newChapters, setNewChapters] = useState("");
  const [saving, setSaving] = useState(false);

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
              setProgress({});
              setCustomSubjects(readGuestCustomSubjects());
            }
          },
          () => {
            if (active) setCustomSubjects(readGuestCustomSubjects());
          },
        );
      } catch {
        if (active) setCustomSubjects(readGuestCustomSubjects());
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
    let stopProg = () => {};
    let stopCustom = () => {};
    (async () => {
      try {
        const [{ realtimeDb }, { onValue, ref }] = await Promise.all([import("@/lib/firebase"), import("firebase/database")]);
        if (!active) return;
        stopProg = onValue(ref(realtimeDb, `users/${uid}/chapterProgress`), (snap) => {
          if (!active) return;
          const next: Record<string, number> = {};
          if (snap.exists()) {
            Object.entries(snap.val() as Record<string, unknown>).forEach(([id, value]) => {
              next[id] = Math.max(0, Math.min(100, Number((value as { progress?: number })?.progress ?? value) || 0));
            });
          }
          setProgress(next);
        });
        stopCustom = onValue(ref(realtimeDb, `users/${uid}/customSubjects`), (snap) => {
          if (!active) return;
          if (!snap.exists()) {
            setCustomSubjects([]);
            return;
          }
          const raw = snap.val() as Record<string, { name?: string; chapters?: string[] }>;
          setCustomSubjects(
            Object.entries(raw).map(([id, item]) => ({
              id,
              name: String(item.name || "Custom Subject"),
              code: String(item.name || "SUB").slice(0, 4).toUpperCase(),
              icon: "book",
              chapters: Array.isArray(item.chapters) ? item.chapters : [],
              isCustom: true,
            })),
          );
        });
      } catch {
        // ignore offline errors
      }
    })();
    return () => {
      active = false;
      stopProg();
      stopCustom();
    };
  }, [uid]);

  const allSubjects = useMemo(() => [...CORE_SUBJECTS, ...customSubjects], [customSubjects]);

  async function addSubject(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setSaving(true);
    const chapters = newChapters
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const entry: CoreSubject = {
      id: `custom-${Date.now()}`,
      name: newName.trim(),
      code: newName.trim().slice(0, 4).toUpperCase(),
      icon: "book",
      chapters: chapters.length ? chapters : ["Unit 1 · Core Concepts", "Unit 2 · Practice"],
      isCustom: true,
    };
    try {
      if (uid) {
        const [{ realtimeDb }, { push, ref, set }] = await Promise.all([import("@/lib/firebase"), import("firebase/database")]);
        const node = push(ref(realtimeDb, `users/${uid}/customSubjects`));
        await set(node, { name: entry.name, chapters: entry.chapters, createdAt: Date.now() });
      } else {
        const next = [...customSubjects, entry];
        setCustomSubjects(next);
        localStorage.setItem(GUEST_CUSTOM_KEY, JSON.stringify(next));
      }
      setNewName("");
      setNewChapters("");
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  }

  async function removeCustomSubject(id: string) {
    if (uid) {
      const [{ realtimeDb }, { ref, remove }] = await Promise.all([import("@/lib/firebase"), import("firebase/database")]);
      await remove(ref(realtimeDb, `users/${uid}/customSubjects/${id}`));
    } else {
      const next = customSubjects.filter((s) => s.id !== id);
      setCustomSubjects(next);
      localStorage.setItem(GUEST_CUSTOM_KEY, JSON.stringify(next));
    }
  }

  return (
    <main className="page">
      <div className="hero-row">
        <div>
          <p className="eyebrow">SYLLABUS</p>
          <h1>Subjects</h1>
          <p className="muted">Live chapter completion synced from your Study workspace across Class 12 & custom subjects.</p>
        </div>
        <button className="primary" onClick={() => setShowAdd((v) => !v)}>
          <LakshyaIcon name="plus" size={15} /> {showAdd ? "Close" : "Add subject"}
        </button>
      </div>

      {showAdd && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={addSubject}>
          <div className="panel-head">
            <div>
              <p className="eyebrow">CUSTOM SUBJECT</p>
              <h2>Add a subject to track</h2>
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr auto", gap: 12, alignItems: "end" }}>
            <label className="lk-field" style={{ marginBottom: 0 }}>
              <span>Subject Name</span>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Computer Science" required />
            </label>
            <label className="lk-field" style={{ marginBottom: 0 }}>
              <span>Chapters (comma separated)</span>
              <input value={newChapters} onChange={(e) => setNewChapters(e.target.value)} placeholder="e.g. Python Revision, SQL, Computer Networks" />
            </label>
            <button type="submit" className="primary" disabled={saving}>
              <LakshyaIcon name="save" size={14} /> {saving ? "Adding..." : "Save"}
            </button>
          </div>
        </form>
      )}

      <div className="subject-grid">
        {allSubjects.map((s) => {
          const doneCount = s.chapters.filter((ch) => (progress[chapterId(s.name, ch)] || 0) >= 100).length;
          const pct = s.chapters.length ? Math.round((doneCount / s.chapters.length) * 100) : 0;
          const nextChapter = s.chapters.find((ch) => (progress[chapterId(s.name, ch)] || 0) < 100) || "All chapters done";
          const targetHref = s.isCustom
            ? `/study/chapter?subject=${encodeURIComponent(s.name)}&chapter=${encodeURIComponent(s.chapters[0] || s.name)}`
            : `/study/${encodeURIComponent(s.id)}`;

          return (
            <article className="subject" key={s.id}>
              <div className="subject-top">
                <div className="subject-icon">
                  <LakshyaIcon name={s.icon} size={18} />
                </div>
                <span className="tabular-nums">{pct}%</span>
              </div>
              <h3>{s.name}</h3>
              <small className="tabular-nums">
                {doneCount} of {s.chapters.length} chapters completed
              </small>
              <div className="bar">
                <i style={{ width: `${pct}%` }} />
              </div>
              <p className="muted">Next: {nextChapter}</p>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <Link className="secondary" href={targetHref}>
                  Open subject <LakshyaIcon name="arrow-right" size={14} />
                </Link>
                {s.isCustom && (
                  <button className="secondary" onClick={() => removeCustomSubject(s.id)} aria-label={`Remove ${s.name}`} style={{ marginLeft: "auto" }}>
                    <LakshyaIcon name="trash" size={14} />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
