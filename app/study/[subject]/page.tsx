"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import styles from "./subject-detail.module.css";
import { LakshyaIcon } from "../../components/lakshya-icon";

const curriculum = {
  physics: { name: "Physics", chapters: ["Electric Charges & Fields", "Electrostatic Potential & Capacitance", "Current Electricity", "Moving Charges & Magnetism", "Magnetism & Matter", "Electromagnetic Induction", "Alternating Current", "Electromagnetic Waves", "Ray Optics & Optical Instruments", "Wave Optics", "Dual Nature of Radiation & Matter", "Atoms", "Nuclei", "Semiconductor Electronics"] },
  chemistry: { name: "Chemistry", chapters: ["Solutions", "Electrochemistry", "Chemical Kinetics", "d- and f-Block Elements", "Coordination Compounds", "Haloalkanes & Haloarenes", "Alcohols, Phenols & Ethers", "Aldehydes, Ketones & Carboxylic Acids", "Amines", "Biomolecules", "Polymers", "Chemistry in Everyday Life"] },
  mathematics: { name: "Mathematics", chapters: ["Relations & Functions", "Inverse Trigonometric Functions", "Matrices", "Determinants", "Continuity & Differentiability", "Applications of Derivatives", "Integrals", "Applications of Integrals", "Differential Equations", "Vector Algebra", "Three Dimensional Geometry", "Probability"] },
  english: { name: "English", chapters: ["The Last Lesson", "Lost Spring", "Deep Water", "The Rattrap", "Indigo", "Poets and Pancakes", "The Interview", "Going Places", "My Mother at Sixty-Six", "An Elementary School Classroom in a Slum", "Keeping Quiet", "A Thing of Beauty", "A Roadside Stand", "Aunt Jennifer's Tigers", "The Third Level", "The Tiger King", "Journey to the End of the Earth", "The Enemy", "On the Face of It", "Memories of Childhood"] },
  hindi: { name: "Hindi", chapters: ["आत्मपरिचय", "एक गीत", "पतंग", "कविता के बहाने", "कैमरे में बंद अपाहिज", "सहर्ष स्वीकारा है", "उषा", "बादल राग", "कवितावली", "लक्ष्मण-मूर्छा और राम का विलाप", "रुबाइयाँ", "छोटा मेरा खेत", "बगुलों के पंख", "सिल्वर वैडिंग", "जूझ", "अतीत में दबे पाँव", "डायरी के पन्ने"] },
} as const;

type Material = "quiz" | "notes" | "summary" | "flashcards" | "practice" | "pyq" | "tricky";
const materialInfo: { key: Material; icon: string; title: string; desc: string }[] = [
  { key: "quiz", icon: "brain", title: "Quiz / क्विज़", desc: "Chapter-wise MCQs & timed tests" },
  { key: "notes", icon: "note", title: "Notes / नोट्स", desc: "AI-assisted detailed chapter notes" },
  { key: "summary", icon: "file", title: "Summary / सारांश", desc: "AI quick revision summaries" },
  { key: "flashcards", icon: "list", title: "Flashcards / फ्लैशकार्ड", desc: "AI active-recall revision cards" },
  { key: "practice", icon: "pen", title: "Practice / अभ्यास", desc: "Concept & JEE-level AI practice" },
  { key: "pyq", icon: "book", title: "PYQ / पिछले वर्ष के प्रश्न", desc: "Chapter-wise PYQ practice with AI" },
  { key: "tricky", icon: "bolt", title: "Tricky Questions / ट्रिकी प्रश्न", desc: "High-thinking questions & common traps" },
];

export default function SubjectPage({ params }: { params: Promise<{ subject: string }> }) {
  const [subjectKey, setSubjectKey] = useState<keyof typeof curriculum>("physics");
  const [tab, setTab] = useState<"chapters" | "materials">("chapters");
  const [openMaterial, setOpenMaterial] = useState<Material | null>(null);
  const [progress, setProgress] = useState<Record<string, number>>({});

  useEffect(() => { params.then(({ subject }) => { if (subject.toLowerCase() in curriculum) setSubjectKey(subject.toLowerCase() as keyof typeof curriculum); }); }, [params]);
  const data = curriculum[subjectKey];
  const chapterId = (chapter: string) => `${data.name.toLowerCase()}-${chapter.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;

  useEffect(() => {
    let active = true;
    let stopAuth = () => {};
    let stopProgress = () => {};
    (async () => {
      try {
        const [{ auth }, { onAuthStateChanged }, { subscribeToChapterProgress }] = await Promise.all([
          import("@/lib/firebase"),
          import("firebase/auth"),
          import("@/lib/study-storage"),
        ]);
        if (!active) return;
        stopAuth = onAuthStateChanged(auth, (user) => {
          stopProgress();
          stopProgress = () => {};
          if (!user || !active) {
            if (active) setProgress({});
            return;
          }
          stopProgress = subscribeToChapterProgress(
            user.uid,
            (next) => {
              if (active) setProgress(next);
            },
            () => {
              if (active) setProgress({});
            },
          );
        });
      } catch {
        if (active) setProgress({});
      }
    })();
    return () => {
      active = false;
      stopProgress();
      stopAuth();
    };
  }, [subjectKey]);

  const done = useMemo(() => data.chapters.filter(ch => progress[chapterId(ch)] >= 100).length, [data.chapters, progress]);
  const percent = data.chapters.length ? Math.round((done / data.chapters.length) * 100) : 0;
  const aiChapter = (chapter: string, material?: Material) => `/study/ai-chapter?subject=${encodeURIComponent(data.name)}&chapter=${encodeURIComponent(chapter)}${material ? `&material=${encodeURIComponent(material)}` : ""}`;
  const aiImage = (chapter: string) => `/study/ai-image?subject=${encodeURIComponent(data.name)}&chapter=${encodeURIComponent(chapter)}`;

  if (!data) return <main className="page"><h1>Subject not found</h1><Link className="primary" href="/study">Back to Study</Link></main>;

  return <main className={`page ${styles.subjectDetailPage}`}>
    <header className={styles.subjectHeader}><Link href="/study" className={styles.back} aria-label="Back"><LakshyaIcon name="chevron-left" size={18}/></Link><div><h1>{data.name}</h1><p>Class 12 • {data.chapters.length} chapters</p></div><div className={styles.progressPill}><b>{percent}%</b><small>{done}/{data.chapters.length} done</small></div></header>
    <nav className={styles.tabs}><button className={tab === "chapters" ? styles.activeTab : ""} onClick={() => setTab("chapters")}>Chapters</button><button className={tab === "materials" ? styles.activeTab : ""} onClick={() => setTab("materials")}>Study Material</button></nav>

    {tab === "chapters" ? <><div className={styles.infoBar}><span>Completion % depends on lecture & chapter progress!</span><b>{done}/{data.chapters.length} completed</b></div><section className={styles.chapterList}>{data.chapters.map((chapter, index) => { const completed = progress[chapterId(chapter)] >= 100; return <article className={`${styles.chapterCard} ${completed ? styles.completed : ""}`} key={chapter}><span className={styles.chapterNumber}>CH - {String(index + 1).padStart(2, "0")}</span><Link href={aiChapter(chapter)} className={styles.chapterBody}><b>{chapter}</b><small>Concepts · AI Learning · NCERT · Practice · Revision</small></Link><Link href={aiImage(chapter)} style={{display:"inline-flex",alignItems:"center",justifyContent:"center",gap:5,textDecoration:"none",fontSize:9,fontWeight:900,padding:"7px 8px",borderRadius:9,background:"linear-gradient(135deg,#eee9ff,#f9e8ff)",color:"#5b4cc5",whiteSpace:"nowrap"}}><LakshyaIcon name="image" size={13}/>Image AI</Link><span className={styles.chapterProgress}>{completed ? <LakshyaIcon name="check" size={14}/> : `${progress[chapterId(chapter)] || 0}%`}</span><Link href={aiChapter(chapter)} className={styles.chapterArrow} aria-label="Open chapter"><LakshyaIcon name="chevron-right" size={16}/></Link></article>; })}</section></> : <>
      <section className={styles.materialIntro}><p>STUDY MATERIAL / पढ़ाई सामग्री</p><h2>{data.name} • Learn, practise & revise with AI</h2><span>हर material chapter-wise खुलेगा और उसी chapter workspace में AI से पढ़कर MCQ, notes, summary, flashcard, practice, PYQ और tricky questions save किए जा सकेंगे।</span></section>
      <section className={styles.materialList}>{materialInfo.map(item => { const open = openMaterial === item.key; return <div className={`${styles.materialCard} ${open ? styles.materialOpen : ""}`} key={item.key}><button className={styles.materialRow} onClick={() => setOpenMaterial(open ? null : item.key)}><span className={styles.materialIcon}><LakshyaIcon name={item.icon} size={20}/></span><span><b>{item.title}</b><small>{item.desc}</small></span><strong><LakshyaIcon name={open ? "chevron-down" : "chevron-right"} size={16}/></strong></button>{open && <div className={styles.materialChapters}>{data.chapters.map((chapter, index) => { const href = aiChapter(chapter, item.key); return <div className={styles.materialChapter} key={chapter}><Link href={href}><span><LakshyaIcon name="file" size={15}/></span><b>{String(index + 1).padStart(2, "0")} · {chapter}</b></Link><Link href={href} className={item.key === "quiz" ? styles.startButton : styles.openButton}>{item.key === "quiz" ? "Start AI MCQ" : "Open AI"}</Link><Link href={aiImage(chapter)} style={{display:"inline-flex",alignItems:"center",gap:4,fontSize:8,fontWeight:900,color:"#5b4cc5",textDecoration:"none",padding:"6px 7px"}}><LakshyaIcon name="image" size={12}/>Image</Link></div>; })}</div>}</div>; })}</section>
    </>}
  </main>;
}
