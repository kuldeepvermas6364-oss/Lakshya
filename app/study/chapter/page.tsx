"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LakshyaIcon } from "../../components/lakshya-icon";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "../../../lib/firebase";
import {
  deleteChapterWorkspaceItem,
  saveChapterWorkspaceItem,
  subscribeToChapterWorkspaceItems,
} from "../../../lib/study-storage";

type Category = "mcq" | "flashcards" | "keyPoints" | "quickRevision";
type SavedItem = { id: string; text: string; createdAt: number };
type Workspace = Record<Category, Record<string, SavedItem>>;
const emptyWorkspace = (): Workspace => ({ mcq: {}, flashcards: {}, keyPoints: {}, quickRevision: {} });
const labels: Record<Category, string> = { mcq: "MCQ Bank / MCQ बैंक", flashcards: "Flashcards / फ्लैशकार्ड", keyPoints: "Key Points / मुख्य बिंदु", quickRevision: "Quick Revision / त्वरित रिवीजन" };

const chapterLists: Record<string, string[]> = {
  Physics: ["Electric Charges and Fields", "Electrostatic Potential and Capacitance", "Current Electricity", "Moving Charges and Magnetism", "Magnetism and Matter", "Electromagnetic Induction", "Alternating Current", "Electromagnetic Waves", "Ray Optics and Optical Instruments", "Wave Optics", "Dual Nature of Radiation and Matter", "Atoms", "Nuclei", "Semiconductor Electronics"],
  Chemistry: ["Solutions", "Electrochemistry", "Chemical Kinetics", "d- and f-Block Elements", "Coordination Compounds", "Haloalkanes and Haloarenes", "Alcohols, Phenols and Ethers", "Aldehydes, Ketones and Carboxylic Acids", "Amines", "Biomolecules", "Polymers", "Chemistry in Everyday Life"],
  Biology: ["Sexual Reproduction in Flowering Plants", "Human Reproduction", "Reproductive Health", "Principles of Inheritance and Variation", "Molecular Basis of Inheritance", "Evolution", "Human Health and Disease", "Biotechnology: Principles and Processes", "Biotechnology and its Applications", "Ecology and Environment"],
};

function officialNcertPdfUrl(subject: string, chapter: string) {
  const index = Math.max(0, (chapterLists[subject] || []).indexOf(chapter));
  if (subject === "Physics") {
    const chapterNo = index + 1;
    const part = chapterNo <= 8 ? 1 : 2;
    return `https://ncert.nic.in/textbook/pdf/leph${part}${String(chapterNo).padStart(2, "0")}.pdf`;
  }
  if (subject === "Chemistry") {
    const chapterNo = index + 1;
    const part = chapterNo <= 5 ? 1 : 2;
    const localNo = part === 1 ? chapterNo : chapterNo - 5;
    return `https://ncert.nic.in/textbook/pdf/lech${part}${String(localNo).padStart(2, "0")}.pdf`;
  }
  if (subject === "Biology") return `https://ncert.nic.in/textbook/pdf/lebo1${String(index + 1).padStart(2, "0")}.pdf`;
  return "https://ncert.nic.in/textbook.php";
}

function viewerUrl(officialUrl: string) {
  return `/api/ncert/pdf?url=${encodeURIComponent(officialUrl)}`;
}

export default function ChapterWorkspacePage() {
  const [user, setUser] = useState<User | null>(null);
  const [subject, setSubject] = useState("Physics");
  const [chapter, setChapter] = useState("Electric Charges and Fields");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [selectedText, setSelectedText] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [capturing, setCapturing] = useState<Category | null>(null);
  const [message, setMessage] = useState("");
  const [workspace, setWorkspace] = useState<Workspace>(emptyWorkspace());
  const [showNcert, setShowNcert] = useState(true);
  const [ncertPage, setNcertPage] = useState(1);
  const [pdfFailed, setPdfFailed] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    setSubject(p.get("subject") || "Physics");
    setChapter(p.get("chapter") || "Electric Charges and Fields");
  }, []);
  useEffect(() => onAuthStateChanged(auth, setUser), []);

  const workspaceKey = useMemo(() => encodeURIComponent(`${subject}__${chapter}`), [subject, chapter]);
  const chapters = chapterLists[subject] || [];
  const chapterIndex = Math.max(0, chapters.indexOf(chapter));
  const prevChapter = chapters[chapterIndex - 1];
  const nextChapter = chapters[chapterIndex + 1];
  const officialPdf = useMemo(() => officialNcertPdfUrl(subject, chapter), [subject, chapter]);
  const pdfUrl = useMemo(() => viewerUrl(officialPdf), [officialPdf]);

  useEffect(() => {
    setNcertPage(1);
    setSelectedText("");
    setPdfFailed(false);
  }, [subject, chapter]);

  useEffect(() => {
    if (!user) { setWorkspace(emptyWorkspace()); return; }
    return subscribeToChapterWorkspaceItems(
      user.uid,
      workspaceKey,
      (items) => {
        const next = emptyWorkspace();
        items.forEach((item) => {
          const cat = item.category as Category;
          if (cat in next) {
            next[cat][item.id] = { id: item.id, text: item.text, createdAt: item.createdAt };
          }
        });
        setWorkspace(next);
      },
      () => setMessage("Saved items load नहीं हो सके / Saved items could not be loaded."),
    );
  }, [user, workspaceKey]);

  function focusAI() {
    document.getElementById("lakshya-ai")?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => document.getElementById("lakshya-ai-question")?.focus(), 450);
  }

  async function askAI(custom?: string) {
    const prompt = (custom ?? question).trim();
    if (!prompt || loading) return;
    setLoading(true); setAnswer("");
    try {
      const res = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        stream: false,
        message: `You are teaching Class 12 ${subject}, chapter ${chapter}. ${custom ? "The student selected this NCERT text and wants it explained:" : "Student question:"}\n\n${prompt}\n\nExplain accurately and simply in a natural Hindi + English mix. Keep important terms in English with Hindi explanation. Stay faithful to the supplied text. Do not reproduce additional NCERT textbook passages. Do not use raw LaTeX delimiters; write formulas in readable plain text.`,
        context: `Lakshya chapter learning workspace for ${subject} — ${chapter}.`
      }) });
      const raw = await res.text();
      let data: { text?: string; error?: string } = {};
      try { data = JSON.parse(raw); } catch { data = { text: raw }; }
      if (!res.ok) throw new Error(data.error || "AI request failed / AI request असफल हुआ");
      setAnswer(typeof data.text === "string" ? data.text : "No answer returned / कोई उत्तर नहीं मिला।");
    } catch (e) { setAnswer(e instanceof Error ? e.message : "AI temporarily unavailable / AI अभी उपलब्ध नहीं है।"); }
    finally { setLoading(false); }
  }

  async function saveItem(category: Category, text = answer) {
    if (!user) { setMessage("पहले Sign in करें / Please sign in to save your study material."); return; }
    if (!text.trim()) return;
    setSaving(true);
    try { await saveChapterWorkspaceItem(user.uid, workspaceKey, category, text); setMessage(`Saved / सेव हुआ: ${labels[category]} — ${chapter} के अंदर सुरक्षित रहेगा।`); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not save / सेव नहीं हो सका।"); }
    finally { setSaving(false); }
  }

  async function captureWithAI(category: Category) {
    if (!answer.trim()) return;
    if (!user) { setMessage("पहले Sign in करें / Please sign in to keep your captured study item."); return; }
    setCapturing(category);
    try {
      const instruction = category === "mcq" ? "Convert this explanation into ONE exam-quality MCQ. Include Question, four options A-D, and Correct Answer." : "Convert this explanation into ONE concise flashcard. Format exactly as Front: ... and Back: ...";
      const res = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stream: false, message: `${instruction}\n\nChapter: ${subject} — ${chapter}\n\nSource explanation:\n${answer}\n\nKeep it accurate, student-friendly, bilingual where natural, and free of raw LaTeX delimiters.`, context: `AI Capture System for chapter ${chapter}.` }) });
      const raw = await res.text();
      let data: { text?: string; error?: string } = {};
      try { data = JSON.parse(raw); } catch { data = { text: raw }; }
      if (!res.ok) throw new Error(data.error || "AI capture failed / AI capture असफल हुआ");
      await saveItem(category, typeof data.text === "string" ? data.text : answer);
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not create this capture / capture नहीं बन सका."); }
    finally { setCapturing(null); }
  }

  async function deleteItem(category: Category, id: string) {
    if (!user) return;
    try { await deleteChapterWorkspaceItem(user.uid, id); setMessage(`Removed / हटाया गया: ${labels[category]}.`); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not delete / हटाया नहीं जा सका।"); }
  }

  function exportWorkspace() {
    const blob = new Blob([JSON.stringify({ app: "Lakshya", subject, chapter, exportedAt: new Date().toISOString(), workspace }, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `${subject}-${chapter}-Lakshya-captures.json`; a.click(); URL.revokeObjectURL(url); setMessage("Export complete / Export पूरा हुआ।");
  }
  function changeChapter(value: string) { if (value) window.location.href = `/study/chapter?subject=${encodeURIComponent(subject)}&chapter=${encodeURIComponent(value)}`; }

  return <main className="workspace">
    <header>
      <Link href="/study"><LakshyaIcon name="arrow-left" size={13}/> Study / पढ़ाई</Link>
      <div className="title"><span>LAKSHYA • CHAPTER WORKSPACE / अध्याय वर्कस्पेस</span><h1>{chapter}</h1><p>{subject} · AI-powered learning space / AI से सीखने की जगह</p></div>
      <div className="topActions"><button className={showNcert ? "primary" : "secondary"} onClick={() => setShowNcert(v => !v)}><LakshyaIcon name="book" size={13}/> {showNcert ? "Hide NCERT / NCERT छुपाएँ" : "Open NCERT / NCERT खोलें"}</button><button className="aiTopButton" onClick={focusAI}><LakshyaIcon name="sparkles" size={13}/> Lakshya AI / AI से पूछें</button><Link className="secondary" href={`/study/ncert?subject=${encodeURIComponent(subject)}&chapter=${encodeURIComponent(chapter)}`}>NCERT Library / लाइब्रेरी</Link><button onClick={exportWorkspace}><LakshyaIcon name="arrow-up-right" size={13}/> Export / एक्सपोर्ट</button></div>
    </header>
    <nav className="chapterNav"><button disabled={!prevChapter} onClick={() => prevChapter && changeChapter(prevChapter)}><LakshyaIcon name="arrow-left" size={12}/> Previous / पिछला</button><select value={chapter} onChange={e => changeChapter(e.target.value)}>{chapters.map((c, i) => <option key={c} value={c}>{i + 1}. {c}</option>)}</select><button disabled={!nextChapter} onClick={() => nextChapter && changeChapter(nextChapter)}>Next / अगला <LakshyaIcon name="arrow-right" size={12}/></button></nav>
    {message && <div className="notice">{message}</div>}
    {!user && <div className="signin">Sign in करें ताकि आपका saved chapter material devices पर बना रहे / Sign in to keep saved chapter material across devices.</div>}

    <section className="ai aiHero" id="lakshya-ai">
      <div className="aiHeroTop"><div><span className="badge"><LakshyaIcon name="sparkles" size={11}/> LAKSHYA AI • AI STUDY MODE / AI पढ़ाई मोड</span><h2>पूछो → समझो → Save करो / Ask → Understand → Save</h2><p>Chapter के concepts AI से पूछें और answer को MCQ, Flashcard, Key Point या Quick Revision में permanently save करें.</p></div><div className="aiOrb"><LakshyaIcon name="sparkles" size={20}/><small>AI</small></div></div>
      <textarea id="lakshya-ai-question" value={question} onChange={e => setQuestion(e.target.value)} placeholder={`Ask Lakshya AI about ${chapter}… / ${chapter} के बारे में AI से पूछें…`} />
      <button className="primary ask" disabled={!question.trim() || loading} onClick={() => void askAI()}>{loading ? "Thinking… / AI सोच रहा है…" : <><LakshyaIcon name="sparkles" size={13}/> Ask Lakshya AI / Lakshya AI से पूछें <LakshyaIcon name="arrow-right" size={13}/></>}</button>
      {answer && <div className="answer"><div className="answerHead"><b>AI Explanation / AI की व्याख्या</b><span>Editable before saving / Save करने से पहले edit करें</span></div><textarea value={answer} onChange={e => setAnswer(e.target.value)} /><div className="saveButtons"><button disabled={capturing !== null || saving} onClick={() => void captureWithAI("mcq")}>{capturing === "mcq" ? "Creating MCQ…" : <><LakshyaIcon name="sparkles" size={12}/> AI → MCQ / MCQ बनाएं</>}</button><button disabled={capturing !== null || saving} onClick={() => void captureWithAI("flashcards")}>{capturing === "flashcards" ? "Creating Flashcard…" : <><LakshyaIcon name="sparkles" size={12}/> AI → Flashcard / फ्लैशकार्ड</>}</button><button disabled={saving} onClick={() => void saveItem("keyPoints")}><LakshyaIcon name="plus" size={12}/> Key Point / मुख्य बिंदु</button><button disabled={saving} onClick={() => void saveItem("quickRevision")}><LakshyaIcon name="plus" size={12}/> Quick Revision / त्वरित रिवीजन</button></div></div>}
    </section>

    {showNcert && <section className="ncertReader">
      <div className="readerHead"><div><span className="badge">OFFICIAL NCERT • PDF VIEWER / आधिकारिक NCERT</span><h2>{chapter}</h2><p>अब chapter का <b>official NCERT PDF</b> इसी page पर खुलेगा। Mobile browser के iframe block से बचने के लिए Lakshya same-origin secure viewer use करता है.</p></div><div className="readerActions"><button className="aiReaderButton" onClick={focusAI}><LakshyaIcon name="sparkles" size={12}/> Lakshya AI / AI से समझें</button><a href={officialPdf} target="_blank" rel="noreferrer">Open Official PDF <LakshyaIcon name="external" size={11}/> / PDF खोलें</a><a href="https://ncert.nic.in/textbook.php" target="_blank" rel="noreferrer">NCERT Portal <LakshyaIcon name="external" size={11}/> / NCERT पोर्टल</a></div></div>
      <div className="readerToolbar"><button onClick={() => setNcertPage(p => Math.max(1, p - 1))} aria-label="Previous page"><LakshyaIcon name="chevron-left" size={15}/></button><span>Page / पेज {ncertPage}</span><button onClick={() => setNcertPage(p => p + 1)} aria-label="Next page"><LakshyaIcon name="chevron-right" size={15}/></button><span className="readerHint">Official NCERT chapter PDF · Same-origin viewer</span></div>
      <div className="pdfFrame">{pdfFailed ? <div className="pdfFallback"><div className="pdfIcon"><LakshyaIcon name="book" size={40}/></div><h3>PDF viewer load नहीं हो पाया</h3><p>Official NCERT PDF नीचे button से सीधे खोलें.</p><a className="primaryLink" href={officialPdf} target="_blank" rel="noreferrer">Open Official NCERT PDF <LakshyaIcon name="external" size={12}/></a></div> : <iframe title={`NCERT ${chapter}`} src={`${pdfUrl}#page=${ncertPage}&zoom=page-width`} onError={() => setPdfFailed(true)} />}</div>
      <div className="selectionBox"><div><b>Explain NCERT text with AI / NCERT text AI से समझें</b><span>PDF के किसी point को copy करके नीचे paste करें. Lakshya AI उसे simple Hindi + English में समझाएगा.</span></div><textarea value={selectedText} onChange={e => setSelectedText(e.target.value)} placeholder="Paste selected NCERT text here… / चुना हुआ text यहाँ paste करें…" /><div className="selectionActions"><button className="primary" disabled={!selectedText.trim() || loading} onClick={() => void askAI(selectedText)}><LakshyaIcon name="sparkles" size={12}/> Explain with Lakshya AI / AI से समझें</button><button disabled={!selectedText.trim()} onClick={() => setQuestion(selectedText)}>Use as question / Question बनाएं</button><button disabled={!selectedText.trim()} onClick={() => setSelectedText("")}>Clear / साफ करें</button></div></div>
    </section>}

    <section className="saved"><div className="savedHead"><div><span className="badge">YOUR CHAPTER MEMORY / CHAPTER MEMORY</span><h2>Saved inside this chapter / इस chapter में सेव</h2></div><small>Cloud saved / Cloud में सेव · {user ? "Synced / Sync हो रहा है" : "Sign in required / Sign in जरूरी"}</small></div><div className="grid">{(Object.keys(labels) as Category[]).map(k => <article key={k}><h3>{labels[k]} <small>{Object.keys(workspace[k]).length}</small></h3>{Object.values(workspace[k]).length ? Object.values(workspace[k]).sort((a, b) => b.createdAt - a.createdAt).map(item => <div className="item" key={item.id}><div>{item.text}</div>{user && <button className="delete" onClick={() => void deleteItem(k, item.id)}>Delete / हटाएँ</button>}</div>) : <div className="empty">Nothing saved yet / अभी कुछ सेव नहीं है.</div>}</article>)}</div></section>
    <button className="floatingAI" onClick={focusAI} aria-label="Open Lakshya AI / Lakshya AI खोलें"><LakshyaIcon name="sparkles" size={16}/> <span>Lakshya AI</span><small>AI से पूछें</small></button>

    <style jsx>{`body{background:#f6f7fb}.workspace{max-width:1080px;margin:auto;padding:28px 22px 100px;color:#171a2b}.workspace header{display:flex;gap:18px;align-items:flex-end;margin-bottom:12px}.workspace header>a:first-child{align-self:flex-start;color:#697183;text-decoration:none;font-size:11px;font-weight:800}.title{flex:1}.workspace header span{font-size:8px;letter-spacing:.08em;color:#9299a8;font-weight:900}.workspace h1{margin:4px 0;font-size:30px}.workspace header p,.ai p,.readerHead p{margin:0;color:#858c9c;font-size:10px;line-height:1.6}.topActions{display:flex;gap:7px;flex-wrap:wrap}.topActions button,.secondary,.saveButtons button,.selectionActions button,.chapterNav button,.chapterNav select{border:1px solid #dddff0;background:#fff;border-radius:9px;padding:9px 11px;font-size:9px;font-weight:800;color:#5f6676;text-decoration:none}.primary{background:#1b1d2b!important;color:#fff!important;border-color:#1b1d2b!important}.aiTopButton{border-color:#cfc8ff!important;color:#5d55c9!important;background:#faf9ff!important}.notice,.signin{background:#1b1d2b;color:#fff;padding:10px 13px;border-radius:10px;font-size:9px;margin-bottom:12px}.chapterNav{display:flex;gap:7px;align-items:center;margin-bottom:14px}.chapterNav select{flex:1;min-width:0}.chapterNav button:disabled{opacity:.45}.ncertReader,.ai,.saved{background:#fff;border:1px solid #e4e6ef;border-radius:16px;padding:18px;margin-bottom:14px}.aiHero{border-color:#dcd8ff;box-shadow:0 10px 30px rgba(74,63,180,.08);position:relative;scroll-margin-top:18px}.aiHeroTop{display:flex;justify-content:space-between;gap:15px;align-items:flex-start}.aiOrb{width:48px;height:48px;border-radius:15px;background:#6d5ce7;color:#fff;display:flex;align-items:center;justify-content:center;font-size:25px;box-shadow:0 8px 20px rgba(109,92,231,.28);flex:0 0 auto}.aiOrb small{font-size:7px;margin-top:24px;margin-left:-10px}.readerHead{display:flex;justify-content:space-between;gap:15px;align-items:flex-start}.badge{display:inline-block;background:#f0efff;color:#6258df;border-radius:6px;padding:5px 7px;font-size:8px;font-weight:900;letter-spacing:.05em}.readerHead h2,.ai h2,.saved h2{font-size:20px;margin:9px 0 6px}.readerActions{display:flex;gap:7px;flex-wrap:wrap;align-items:center}.readerActions a,.aiReaderButton{border:1px solid #dddff0;border-radius:9px;padding:9px 11px;font-size:9px;font-weight:800;color:#5d55c9;text-decoration:none;white-space:nowrap;background:#fff}.aiReaderButton{border-color:#cfc8ff;background:#f7f5ff;cursor:pointer}.readerToolbar{display:flex;align-items:center;gap:8px;border-top:1px solid #eceef3;margin-top:14px;padding:10px 0;font-size:9px;font-weight:800}.readerToolbar button{border:1px solid #dddff0;background:#fff;border-radius:7px;padding:5px 10px;font-size:14px}.readerHint{margin-left:auto;color:#9299a8;font-size:8px;font-weight:500}.pdfFrame{height:680px;background:#eef0f5;border:1px solid #e0e3ea;border-radius:11px;overflow:hidden}.pdfFrame iframe{width:100%;height:100%;border:0;background:#fff}.pdfFallback{height:100%;display:grid;place-items:center;align-content:center;text-align:center;padding:25px;box-sizing:border-box}.pdfIcon{font-size:46px}.pdfFallback h3{margin:10px 0 5px}.pdfFallback p{font-size:11px;color:#7f8797}.primaryLink{display:inline-block;background:#1b1d2b;color:#fff;text-decoration:none;border-radius:9px;padding:11px 14px;font-size:10px;font-weight:900}.selectionBox{margin-top:12px;border:1px solid #dedbff;background:#faf9ff;border-radius:12px;padding:13px}.selectionBox>div:first-child{display:flex;flex-direction:column;gap:4px}.selectionBox b{font-size:10px}.selectionBox span{font-size:8px;line-height:1.5;color:#7f8797}.selectionBox textarea{width:100%;box-sizing:border-box;min-height:75px;margin-top:10px;border:1px solid #dfdef0;border-radius:9px;padding:10px;font:inherit;font-size:9px;resize:vertical}.selectionActions{display:flex;gap:7px;flex-wrap:wrap;margin-top:7px}.ai>textarea,.answer textarea{width:100%;box-sizing:border-box;min-height:90px;margin-top:13px;border:1px solid #e0e3ec;border-radius:10px;padding:11px;font:inherit;font-size:10px;line-height:1.6;resize:vertical;outline:none}.ask{margin-top:9px;border:0;border-radius:9px;padding:11px 15px;font-size:9px;font-weight:900}.answer{border-top:1px solid #eceef3;margin-top:16px;padding-top:14px}.answerHead{display:flex;justify-content:space-between;gap:10px}.answerHead b{font-size:10px}.answerHead span{font-size:8px;color:#9097a6}.answer textarea{min-height:150px}.saveButtons{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}.saveButtons button{border-color:#d7d3ff;color:#5d55c9}.saveButtons button:disabled,.selectionActions button:disabled{opacity:.55}.savedHead{display:flex;justify-content:space-between;align-items:end;margin-bottom:12px}.savedHead h2{margin-bottom:0}.savedHead small{font-size:8px;color:#9198a6}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:9px}.grid article{border:1px solid #e8eaf0;border-radius:11px;padding:11px;min-height:120px;background:#fbfbfd}.grid h3{font-size:10px;margin:0 0 9px}.grid h3 small{font-size:8px;color:#635bff;margin-left:4px}.item{font-size:9px;line-height:1.5;padding:8px;border-radius:8px;background:#fff;border:1px solid #eef0f4;margin-bottom:6px;white-space:pre-wrap}.delete{margin-top:7px;border:0;background:transparent;color:#a36a72;font-size:8px;font-weight:800;padding:0;cursor:pointer}.empty{font-size:9px;color:#9aa0ad}.floatingAI{position:fixed;right:18px;bottom:22px;z-index:9999;border:1px solid #d0c9ff;border-radius:18px;background:#6d5ce7;color:#fff;box-shadow:0 12px 32px rgba(55,44,150,.28);padding:11px 15px;display:flex;align-items:center;gap:7px;font-size:15px;font-weight:900;cursor:pointer}.floatingAI span{font-size:10px}.floatingAI small{font-size:8px;font-weight:700;opacity:.9;border-left:1px solid rgba(255,255,255,.35);padding-left:7px}@media(max-width:700px){.workspace{padding:20px 14px 105px}.workspace header{align-items:flex-start;flex-wrap:wrap}.title{min-width:60%}.topActions{width:100%}.topActions button,.secondary{flex:1}.readerHead{display:block}.readerActions{margin-top:12px}.pdfFrame{height:560px}.readerHint{display:none}.grid{grid-template-columns:1fr 1fr}.chapterNav select{max-width:55%}.aiHeroTop{align-items:center}.aiHero .ask{width:100%;padding:13px}.saveButtons button,.selectionActions button{flex:1;min-width:135px}.answerHead{align-items:flex-start;flex-direction:column;gap:4px}.workspace h1{font-size:24px}.floatingAI{left:14px;right:14px;bottom:14px;justify-content:center;border-radius:15px;padding:13px 15px}.floatingAI span{font-size:11px}.floatingAI small{font-size:9px}.aiTopButton{min-width:140px}}`}</style>
  </main>;
}
