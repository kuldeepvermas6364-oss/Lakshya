"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { createCommunity, joinCommunity, listCommunities, type CommunityRecord } from "../../lib/community-storage";
import { MediaGallery } from "../components/storage/media-gallery";
import { LakshyaIcon } from "../components/lakshya-icon";
import { MediaUploader } from "../components/storage/media-uploader";
import type { MediaMetadata } from "../../lib/storage";

type Comment = { id:string; authorId:string; authorName:string; text:string; createdAt:number };
const topics=["All","JEE Physics","Chemistry","Mathematics","Boards","Study Tips","Resources"];
type Post = { id:string; authorId:string; name:string; initials:string; time:string; tag:string; text:string; replies:number; likes:number; liked:boolean; following:boolean; media?:MediaMetadata[]; comments:Comment[] };
function relativeTime(v:unknown){const t=typeof v==="number"?v:0;if(!t)return"Just now";const m=Math.max(1,Math.floor((Date.now()-t)/60000));return m<60?`${m} min ago`:m<1440?`${Math.floor(m/60)} hr ago`:`${Math.floor(m/1440)} d ago`}
const COMMUNITY_LOAD_TIMEOUT_MS = 15_000;
const COMMUNITY_LOAD_TIMEOUT_MESSAGE = "Study spaces are taking longer than expected.";
function withCommunityLoadTimeout<T>(request: Promise<T>): Promise<T> {
 return new Promise<T>((resolve, reject) => {
  const timeoutId = window.setTimeout(() => reject(new Error(COMMUNITY_LOAD_TIMEOUT_MESSAGE)), COMMUNITY_LOAD_TIMEOUT_MS);
  request.then(
   value => { window.clearTimeout(timeoutId); resolve(value); },
   reason => { window.clearTimeout(timeoutId); reject(reason); }
  );
 });
}
function Icon({name,size=18}:{name:"heart"|"comment"|"share"|"more"|"send"|"bookmark";size?:number}){const common={width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:1.8,strokeLinecap:"round" as const,strokeLinejoin:"round" as const};if(name==="heart")return <svg {...common}><path d="M20.8 8.7c0 5.1-8.8 10.2-8.8 10.2S3.2 13.8 3.2 8.7A4.7 4.7 0 0 1 12 6.3a4.7 4.7 0 0 1 8.8 2.4Z"/></svg>;if(name==="comment")return <svg {...common}><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-3 2v-4.1A7.4 7.4 0 0 1 4.5 11 7.5 7.5 0 0 1 12 4h.5A7.5 7.5 0 0 1 20 11.5Z"/></svg>;if(name==="share")return <svg {...common}><path d="M20 4 9.2 14.8"/><path d="m20 4-7 16-3.8-5.2L4 11l16-7Z"/></svg>;if(name==="send")return <svg {...common}><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>;if(name==="bookmark")return <svg {...common}><path d="M6 4.8A1.8 1.8 0 0 1 7.8 3h8.4A1.8 1.8 0 0 1 18 4.8V21l-6-4-6 4Z"/></svg>;return <svg {...common}><circle cx="5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1" fill="currentColor" stroke="none"/></svg>}

export default function CommunityPage(){
 const [composer,setComposer]=useState("");const [quick,setQuick]=useState<string|null>(null);const [notifications,setNotifications]=useState(false);const [space,setSpace]=useState<CommunityRecord|null>(null);const [topic,setTopic]=useState("All");const [search,setSearch]=useState("");const [saved,setSaved]=useState<string[]>([]);const [reported,setReported]=useState<string[]>([]);const [menu,setMenu]=useState<string|null>(null);const [composerMedia,setComposerMedia]=useState<MediaMetadata[]>([]);const [rawPosts,setRawPosts]=useState<Array<{id:string;authorId:string;name:string;initials:string;time:string;createdAt:number;tag:string;text:string;replies:number;likes:number;liked:boolean;media?:MediaMetadata[]}>>([]);const [followingMap,setFollowingMap]=useState<Record<string,boolean>>({});const [commentsMap,setCommentsMap]=useState<Record<string,Comment[]>>({});const [postsLoading,setPostsLoading]=useState(true);const [postsError,setPostsError]=useState("");const [feedRetry,setFeedRetry]=useState(0);const [userId,setUserId]=useState<string|null>(null);const [authReady,setAuthReady]=useState(false);const [communities,setCommunities]=useState<CommunityRecord[]>([]);const [communitiesError,setCommunitiesError]=useState("");const [communitiesLoading,setCommunitiesLoading]=useState(true);const [newSpace,setNewSpace]=useState("");const [joined,setJoined]=useState<string[]>([]);const [openComments,setOpenComments]=useState<Record<string,boolean>>({});const [commentText,setCommentText]=useState<Record<string,string>>({});const [error,setError]=useState("");const [publishing,setPublishing]=useState(false);const [feedTab,setFeedTab]=useState("For you");const [selectedPost,setSelectedPost]=useState<Post|null>(null);const [directoryOpen,setDirectoryOpen]=useState(false);const [muted,setMuted]=useState<string[]>([]);const [blocked,setBlocked]=useState<string[]>([]);const [notice,setNotice]=useState<string[]>([]);
 useEffect(() => onAuthStateChanged(auth, (user) => {
  setUserId(user?.uid ?? null);
  setJoined([]);
  setAuthReady(true);
 }), []);
 useEffect(()=>{
  if(!authReady||!userId){setFollowingMap({});return;}
  const unsub=onSnapshot(query(collection(db,"users",userId,"following"),limit(200)),snap=>{
   const next:Record<string,boolean>={};
   snap.docs.forEach(d=>{next[d.id]=true;});
   setFollowingMap(next);
  },()=>{});
  return()=>unsub();
 },[authReady,userId]);
 useEffect(()=>{
  if(!authReady)return;
  if(!userId){setRawPosts([]);setPostsError("Please sign in to view community discussions.");setPostsLoading(false);return;}
  let active=true;
  setPostsLoading(true);
  setPostsError("");
  const loadTimeoutId=window.setTimeout(()=>{
   if(!active)return;
   setPostsError("Discussion feed is taking longer than expected. Check your connection and try again.");
   setPostsLoading(false);
  },COMMUNITY_LOAD_TIMEOUT_MS);
  const unsubscribe=onSnapshot(query(collection(db,"posts"),limit(60)),snap=>{
   if(!active)return;
   window.clearTimeout(loadTimeoutId);
   const live=snap.docs.map(docSnap=>{
    const d=docSnap.data() as Record<string,any>;
    const name=typeof d.authorName==="string"&&d.authorName?d.authorName:"Student";
    const likesBy=d.likesBy&&typeof d.likesBy==="object"?(d.likesBy as Record<string,boolean>):{};
    const likesCount=Object.keys(likesBy).length>0?Object.keys(likesBy).length:Number(d.likes||0);
    return{
     id:docSnap.id,
     authorId:String(d.authorId||""),
     name,
     initials:name.slice(0,1).toUpperCase(),
     time:relativeTime(d.createdAt),
     createdAt:Number(d.createdAt||0),
     tag:typeof d.tag==="string"?d.tag:"Discussion",
     text:typeof d.text==="string"?d.text:"",
     replies:Number(d.replies||0),
     likes:likesCount,
     liked:!!(userId&&likesBy[userId]),
     media:Array.isArray(d.media)?d.media as MediaMetadata[]:undefined
    };
   }).sort((a,b)=>b.createdAt-a.createdAt);
   setRawPosts(live);
   setPostsError("");
   setPostsLoading(false);
  },()=>{
   if(!active)return;
   window.clearTimeout(loadTimeoutId);
   setPostsError("Discussion feed could not be loaded. Check your connection and try again.");
   setPostsLoading(false);
  });
  return()=>{active=false;window.clearTimeout(loadTimeoutId);unsubscribe()};
 },[authReady,userId,feedRetry]);
 const posts:Post[]=rawPosts.map(p=>({...p,following:!!followingMap[p.authorId],comments:commentsMap[p.id]||[],replies:(commentsMap[p.id]?.length)||p.replies}));
 useEffect(() => {
  if (!authReady) return;
  if (!userId) {
   setCommunities([]);
   setJoined([]);
   setCommunitiesError("Please sign in to view study spaces.");
   setCommunitiesLoading(false);
   return;
  }
  let active = true;
  setCommunitiesLoading(true);
  withCommunityLoadTimeout(listCommunities("All", 30, userId))
   .then((value) => {
    if (!active) return;
    setCommunities(value);
    setJoined(value.filter((community) => community.isMember).map((community) => community.id));
    setCommunitiesError("");
   })
   .catch((loadError: unknown) => {
    if (!active) return;
    const timedOut = loadError instanceof Error && loadError.message === COMMUNITY_LOAD_TIMEOUT_MESSAGE;
    setCommunitiesError(
     timedOut
      ? `${COMMUNITY_LOAD_TIMEOUT_MESSAGE} Check your connection and try again.`
      : "Study spaces could not be loaded. Check your connection and try again."
    );
   })
   .finally(() => {
    if (active) setCommunitiesLoading(false);
   });
  return () => { active = false; };
 }, [authReady, userId]);
 useEffect(()=>{try{const raw=localStorage.getItem("lakshya-community-saved");if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed))setSaved(parsed)}const m=localStorage.getItem("lakshya-community-muted");if(m){const parsed=JSON.parse(m);if(Array.isArray(parsed))setMuted(parsed)}const b=localStorage.getItem("lakshya-community-blocked");if(b){const parsed=JSON.parse(b);if(Array.isArray(parsed))setBlocked(parsed)}}catch{}} ,[]);
 useEffect(()=>{try{localStorage.setItem("lakshya-community-saved",JSON.stringify(saved));localStorage.setItem("lakshya-community-muted",JSON.stringify(muted));localStorage.setItem("lakshya-community-blocked",JSON.stringify(blocked))}catch{}},[saved,muted,blocked]);
 async function loadComments(postId:string){try{const snap=await getDocs(query(collection(db,"posts",postId,"comments"),limit(50)));const list=snap.docs.map(d=>{const c=d.data() as Record<string,unknown>;return{id:d.id,authorId:String(c.authorId||""),authorName:String(c.authorName||"Student"),text:String(c.text||""),createdAt:Number(c.createdAt||0)}}).sort((a,b)=>a.createdAt-b.createdAt);setCommentsMap(m=>({...m,[postId]:list}))}catch{}}
 async function toggleCommentsDrawer(postId:string){const next=!openComments[postId];setOpenComments(x=>({...x,[postId]:next}));if(next)await loadComments(postId)}
 async function publish(){const text=composer.trim();if(!userId){setError("Please sign in before posting.");return}if(!text&&!composerMedia.length){setError("Write something or add an image first.");return}if(publishing)return;setPublishing(true);setError("");try{const displayName=auth.currentUser?.displayName||"Student";const tag=quick==="doubt"?"JEE Physics":quick==="notes"?"Resources":quick==="partners"?"Study Tips":"Discussion";await addDoc(collection(db,"posts"),{authorId:userId,authorName:displayName,tag,text,media:composerMedia,likes:0,replies:0,likesBy:{},createdAt:Date.now()});setComposer("");setComposerMedia([]);setQuick(null)}catch(e){setError(e instanceof Error?e.message:"Could not publish post. Please try again.")}finally{setPublishing(false)}}
 async function toggleLike(post:Post){if(!userId||post.id.startsWith("demo-"))return;const next=!post.liked;try{await updateDoc(doc(db,"posts",post.id),{[`likesBy.${userId}`]:next?true:deleteField(),likes:Math.max(0,post.likes+(next?1:-1))})}catch(e){setError(e instanceof Error?e.message:"Could not update like.")}}
 async function addComment(post:Post){const text=(commentText[post.id]||"").trim();if(!userId||post.id.startsWith("demo-")||!text)return;try{const commentPayload={authorId:userId,authorName:auth.currentUser?.displayName||"Student",text,createdAt:Date.now()};const created=await addDoc(collection(db,"posts",post.id,"comments"),commentPayload);setCommentsMap(m=>({...m,[post.id]:[...(m[post.id]||[]),{id:created.id,...commentPayload}]}));await updateDoc(doc(db,"posts",post.id),{replies:(commentsMap[post.id]?.length??post.replies)+1}).catch(()=>{});setCommentText(x=>({...x,[post.id]:""}))}catch(e){setError(e instanceof Error?e.message:"Could not add comment.")}}
 async function toggleFollow(post:Post){if(!userId||!post.authorId||post.authorId===userId||post.id.startsWith("demo-"))return;const next=!post.following;try{if(next){await Promise.all([setDoc(doc(db,"users",post.authorId,"followers",userId),{followerId:userId,createdAt:Date.now()}),setDoc(doc(db,"users",userId,"following",post.authorId),{targetId:post.authorId,createdAt:Date.now()})])}else{await Promise.all([deleteDoc(doc(db,"users",post.authorId,"followers",userId)),deleteDoc(doc(db,"users",userId,"following",post.authorId))])}}catch(e){setError(e instanceof Error?e.message:"Could not update follow.")}}
 async function sharePost(post:Post){const url=`${window.location.origin}/community?post=${encodeURIComponent(post.id)}`;try{if(navigator.share)await navigator.share({title:`Lakshya · ${post.name}`,text:post.text.slice(0,140),url});else{await navigator.clipboard.writeText(url);setError("Post link copied")}}catch{}}
 async function retryCommunities() {
  if (communitiesLoading) return;
  if (!userId) {
   setCommunitiesError("Please sign in to view study spaces.");
   return;
  }
  const requestedUserId = userId;
  setCommunitiesLoading(true);
  const minimumLoading = new Promise<void>((resolve) => window.setTimeout(resolve, 500));
  try {
   const value = await withCommunityLoadTimeout(listCommunities("All", 30, requestedUserId));
   await minimumLoading;
   if (auth.currentUser?.uid !== requestedUserId) return;
   setCommunities(value);
   setJoined(value.filter((community) => community.isMember).map((community) => community.id));
   setCommunitiesError("");
  } catch (loadError: unknown) {
   await minimumLoading;
   if (auth.currentUser?.uid !== requestedUserId) return;
   const timedOut = loadError instanceof Error && loadError.message === COMMUNITY_LOAD_TIMEOUT_MESSAGE;
   setCommunitiesError(
    timedOut
     ? "Retry timed out. Study spaces are taking longer than expected. Check your connection and try again."
     : "Retry failed. Study spaces could not be loaded. Check your connection and try again."
   );
  } finally {
   if (auth.currentUser?.uid === requestedUserId) setCommunitiesLoading(false);
  }
 }
 async function createSpace(){if(!userId||!newSpace.trim()){setError("Sign in and enter a study-space name.");return}try{const name=newSpace.trim();const id=await createCommunity(userId,{name,slug:name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""),category:"Study",type:"public",tagline:"A Lakshya study space"});setCommunities(x=>[{id,name,slug:id,ownerId:userId,memberCount:1,isMember:true,category:"Study",type:"public"},...x]);setJoined(x=>x.includes(id)?x:[...x,id]);setNewSpace("")}catch(e){setError(e instanceof Error?e.message:"Could not create study space")}}
 async function savePost(id:string){setSaved(x=>x.includes(id)?x.filter(v=>v!==id):x.concat(id));setMenu(null)}
 async function reportPost(id:string){setReported(x=>x.includes(id)?x:x.concat(id));setMenu(null);if(userId){await addDoc(collection(db,"reports"),{reporterId:userId,targetType:"post",targetId:id,reason:"Reported from Community feed",details:"",status:"open",createdAt:Date.now()}).catch(()=>{})}setError("Thanks. This post has been reported for review.")}
 function muteAuthor(id:string){setMuted(x=>x.includes(id)?x.filter(v=>v!==id):x.concat(id));setMenu(null)}
 function blockAuthor(id:string){setBlocked(x=>x.includes(id)?x.filter(v=>v!==id):x.concat(id));setMenu(null)}
 async function join(id:string){if(!userId){setError("Please sign in to join a study space.");return}if(joined.includes(id))return;try{await joinCommunity(id,userId);setJoined(x=>x.includes(id)?x:[...x,id]);setCommunities(items=>items.map(item=>item.id===id?{...item,isMember:true}:item))}catch(e){setError(e instanceof Error?e.message:"Could not join space")}}
 const visiblePosts=posts.filter(post=>!blocked.includes(post.authorId)&&!muted.includes(post.authorId)&& (topic==="All"||post.tag===topic||post.tag.includes(topic))&&(!search.trim()||`${post.name} ${post.tag} ${post.text}`.toLowerCase().includes(search.toLowerCase()))&&!reported.includes(post.id)).filter(post=>feedTab==="My discussions"?post.authorId===userId:feedTab==="Saved"?saved.includes(post.id):true);
 return <main className="community-page"><header className="community-header"><a href="/" className="back"><LakshyaIcon name="chevron-left" size={15}/> Dashboard</a><div><p>LAKSHYA COMMUNITY</p><h1>Learn together.</h1><span>Ask doubts, share notes, discuss preparation and find study partners.</span></div><div className="header-actions"><button className="notify-btn" onClick={()=>setNotifications(!notifications)}><LakshyaIcon name="bell" size={18}/><i>{Math.min(9,posts.reduce((n,p)=>n+p.comments.length,0))}</i></button><button className="new-post" onClick={()=>document.getElementById("post-box")?.focus()}><LakshyaIcon name="pen" size={15}/> New post</button><button className="directory-btn" onClick={()=>setDirectoryOpen(true)}>Members</button></div></header><section className="story-rail" aria-label="Student activity"><div className="story-item own-story"><button className="story-ring own-ring" aria-label="Create a post" onClick={()=>document.getElementById("post-box")?.focus()}><span className="story-avatar">{(auth.currentUser?.displayName||auth.currentUser?.email||"S").slice(0,1).toUpperCase()}</span><i>+</i></button><small>Your post</small></div>{Array.from(new Map(posts.filter(p=>!blocked.includes(p.authorId)&&!muted.includes(p.authorId)).map(p=>[p.authorId,p])).values()).filter(p=>p.authorId!==userId).slice(0,12).map((p,i)=><button className="story-item" key={p.authorId||p.id} onClick={()=>setSelectedPost(p)}><span className={`story-ring story-tone-${i%5}`}><span className="story-avatar">{p.initials}</span></span><small>{p.name}</small></button>)}</section><div className="community-quick"><button className="quick-card active" onClick={()=>{setQuick("doubt");document.getElementById("post-box")?.focus()}}><span className="quick-icon"><LakshyaIcon name="help" size={20}/></span><div><b>Ask a doubt</b><small>Get help from students</small></div></button><button className="quick-card" onClick={()=>{setQuick("notes");document.getElementById("post-box")?.focus()}}><span className="quick-icon"><LakshyaIcon name="notebook" size={20}/></span><div><b>Share notes</b><small>Help your community</small></div></button><button className="quick-card" onClick={()=>{setQuick("partners");setDirectoryOpen(true)}}><span className="quick-icon"><LakshyaIcon name="users" size={20}/></span><div><b>Study partners</b><small>Find your people</small></div></button><button className="quick-card" onClick={()=>{setQuick("spaces");setDirectoryOpen(true)}}><span className="quick-icon"><LakshyaIcon name="map" size={20}/></span><div><b>Study spaces</b><small>Join a topic</small></div></button></div>{notifications&&<div className="notify-panel"><b>Notifications</b>{posts.some(p=>p.comments.length)?posts.filter(p=>p.comments.length).slice(0,5).map(p=><span key={p.id}><LakshyaIcon name="comment" size={13}/> {p.comments.length} discussion update{p.comments.length>1?"s":""} on {p.name}’s post</span>):<span>No new community activity yet.</span>}<button onClick={()=>setNotifications(false)}>Close</button></div>}{quick&&<div className="quick-panel"><b>{quick==="doubt"?"Ask a doubt":quick==="notes"?"Share notes":quick==="partners"?"Study partners":"Study spaces"}</b><p>{quick==="doubt"?"Start a question and get help from students.":quick==="notes"?"Upload notes with your post using the media button.":quick==="partners"?"Browse discussions to find study partners.":"Browse or create a study space from the sidebar."}</p><button onClick={()=>setQuick(null)}>Continue</button></div>}<div className="layout"><section><div className="composer"><div className="avatar">{(auth.currentUser?.displayName||auth.currentUser?.email||"S").slice(0,1).toUpperCase()}</div><textarea id="post-box" value={composer} onChange={e=>setComposer(e.target.value)} placeholder="Ask a question or start a discussion…"/><div className="media-upload"><MediaUploader category="posts" multiple maxFiles={6} onComplete={items=>setComposerMedia(x=>[...x,...items])}/></div><div className="composer-foot"><span># JEE&nbsp;&nbsp; # Boards&nbsp;&nbsp; # Doubts</span><button onClick={()=>void publish()} disabled={publishing}>{publishing?"Posting…":"Post"}</button></div></div><div className="community-tools"><div className="search-wrap"><span><LakshyaIcon name="search" size={15}/></span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search discussions, topics or students…"/></div><div className="topics">{topics.map(t=><button key={t} className={topic===t?"topic active":"topic"} onClick={()=>setTopic(t)}>{t}</button>)}</div></div><div className="feed-tabs">{["For you","Latest","My discussions","Saved"].map(tab=><button key={tab} className={feedTab===tab?"feed-tab active":"feed-tab"} onClick={()=>setFeedTab(tab)}>{tab}{tab==="Saved"&&saved.length?` (${saved.length})`:""}</button>)}</div>{postsLoading?<div className="community-empty" role="status" aria-live="polite"><b>{feedRetry>0?"Retrying discussions…":"Loading discussions…"}</b><small>Fetching the latest posts.</small></div>:postsError?<div className="community-empty" role="alert"><b>{userId?"Discussion feed unavailable":"Sign in to view discussions"}</b><small>{feedRetry>0?"Retry failed. ":""}{postsError}</small>{userId&&<button className="community-retry" onClick={()=>{setPostsLoading(true);setPostsError("");setFeedRetry(x=>x+1)}} disabled={postsLoading}>Try again</button>}{!userId&&<a href="/auth/sign-in?next=%2Fcommunity" aria-label="Sign in to view community discussions" style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:"fit-content",padding:"9px 12px",borderRadius:10,background:"#eef1ff",color:"#5364dc",fontSize:10,fontWeight:800,textDecoration:"none"}}>Sign in to continue</a>}</div>:visiblePosts.length===0?<div className="community-empty" role="status" aria-live="polite"><b>{search.trim()?"No matching discussions":feedTab==="Saved"?"No saved posts yet":feedTab==="My discussions"?"No discussions of yours yet":"No discussions yet"}</b><small>{search.trim()?"Try a different search or topic.":"Start a discussion to help other students learn together."}</small></div>:visiblePosts.map(post=><article className="post" key={post.id}><div className="post-head"><a className="avatar avatar-link" href={post.authorId===userId?"/profile":`/profile?uid=${encodeURIComponent(post.authorId)}`}>{post.initials}</a><div className="author"><b>{post.name}</b><small>{post.time} · Public</small></div>{post.authorId!==userId&&<button className={post.following?"follow following":"follow"} onClick={()=>void toggleFollow(post)}>{post.following?"Following":"Follow"}</button>}<div className="more-wrap"><button className="more" aria-label="More options" onClick={()=>setMenu(menu===post.id?null:post.id)}><Icon name="more" size={19}/></button>{menu===post.id&&<div className="post-menu"><button onClick={()=>void savePost(post.id)}>{saved.includes(post.id)?"Remove save":"Save post"}</button><button onClick={()=>void reportPost(post.id)}>Report post</button><button onClick={()=>muteAuthor(post.authorId)}>{muted.includes(post.authorId)?"Unmute author":"Mute author"}</button><button onClick={()=>blockAuthor(post.authorId)}>{blocked.includes(post.authorId)?"Unblock author":"Block author"}</button></div>}</div></div><span className="tag">{post.tag}</span>{post.text&&<p className="post-text" onClick={()=>setSelectedPost(post)}><b>{post.name}</b> {post.text}</p>}{post.media?.length?<MediaGallery media={post.media}/>:null}<div className="actions insta-actions"><div className="action-cluster"><button className={post.liked?"icon-action liked":"icon-action"} aria-label={post.liked?"Unlike post":"Like post"} onClick={()=>void toggleLike(post)}><Icon name="heart" size={23}/></button><button className="icon-action" aria-label="View comments" onClick={()=>void toggleCommentsDrawer(post.id)}><Icon name="comment" size={23}/></button><button className="icon-action" aria-label="Share post" onClick={()=>void sharePost(post)}><Icon name="share" size={22}/></button></div><button className={saved.includes(post.id)?"icon-action saved-action":"icon-action"} aria-label={saved.includes(post.id)?"Remove saved post":"Save post"} onClick={()=>void savePost(post.id)}><Icon name="bookmark" size={23}/></button></div><div className="post-social-proof"><b>{post.likes.toLocaleString("en-IN")} likes</b><span>{post.replies?`View all ${post.replies} comments`:"Be the first to comment"}</span></div>{openComments[post.id]&&<div className="comments"><div className="comment-list">{post.comments.map(c=><div className="comment" key={c.id}><div className="comment-avatar">{c.authorName.slice(0,1).toUpperCase()}</div><div><b>{c.authorName}</b><span>{c.text}</span></div></div>)}</div>{!post.id.startsWith("demo-")&&<div className="comment-box"><input value={commentText[post.id]||""} onChange={e=>setCommentText(x=>({...x,[post.id]:e.target.value}))} onKeyDown={e=>{if(e.key==="Enter")void addComment(post)}} placeholder="Write a comment…" maxLength={1000}/><button onClick={()=>void addComment(post)} aria-label="Send comment"><Icon name="send" size={17}/></button></div>}</div>}</article>)}</section><aside><div className="side-card"><p>DISCOVER</p><h2>Study spaces</h2>{communitiesLoading&&!communitiesError?<div className="community-empty" role="status" aria-live="polite"><div className="empty-symbol"><LakshyaIcon name="users" size={20}/></div><b>Loading study spaces…</b><small>Fetching available study spaces.</small></div>:communitiesError?<div className="community-empty" role="alert" aria-atomic="true"><div className="empty-symbol"><LakshyaIcon name="users" size={20}/></div><b>{userId?"Study spaces unavailable":"Sign in to view study spaces"}</b><small>{communitiesError}</small>{communitiesLoading&&<div role="status" aria-live="polite" style={{display:"block",padding:"7px 9px",borderRadius:10,background:"#eef1ff",color:"#5364dc",fontSize:10,fontWeight:800}}>Retrying study spaces…</div>}{userId&&<button className="community-retry" onClick={()=>void retryCommunities()} disabled={communitiesLoading}>{communitiesLoading?"Retrying…":"Try again"}</button>}{!userId&&<a href="/auth/sign-in?next=%2Fcommunity" aria-label="Sign in to view study spaces" style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:"fit-content",padding:"9px 12px",borderRadius:10,background:"#eef1ff",color:"#5364dc",fontSize:10,fontWeight:800,textDecoration:"none"}}>Sign in to continue</a>}</div>:communities.length?communities.slice(0,6).map(c=><div className="space" key={c.id}><button className="space-name" onClick={()=>setSpace(c)}>{c.name}</button><button onClick={()=>void join(c.id)} disabled={joined.includes(c.id)}>{joined.includes(c.id)?"Joined":"Join"}</button></div>):<div className="community-empty"><div className="empty-symbol"><LakshyaIcon name="users" size={20}/></div><b>Your study circle starts here</b><small>No public study spaces have been created yet. Create one below and invite classmates.</small></div>}<div className="create"><input value={newSpace} onChange={e=>setNewSpace(e.target.value)} placeholder="Create study space"/><button onClick={()=>void createSpace()}>Create</button></div></div><div className="side-card safety"><p>COMMUNITY</p><h2>Study. Share. Respect.</h2><small>Keep discussions focused on learning. Never share passwords, phone numbers, addresses or other private information.</small></div></aside></div>{selectedPost&&<div className="modal-backdrop" onClick={()=>setSelectedPost(null)}><div className="space-modal post-detail" onClick={e=>e.stopPropagation()}><button className="modal-x" onClick={()=>setSelectedPost(null)} aria-label="Close"><LakshyaIcon name="close" size={18}/></button><p>{selectedPost.tag}</p><h2>{selectedPost.name}</h2><span>{selectedPost.time}</span><div className="detail-text">{selectedPost.text||"Media post"}</div><button onClick={()=>{const id=selectedPost.id;setSelectedPost(null);if(!openComments[id])void toggleCommentsDrawer(id)}}>Open comments</button></div></div>}{space&&<div className="modal-backdrop" onClick={()=>setSpace(null)}><div className="space-modal" onClick={e=>e.stopPropagation()}><button className="modal-x" onClick={()=>setSpace(null)} aria-label="Close"><LakshyaIcon name="close" size={18}/></button><p>STUDY SPACE</p><h2>{space.name}</h2><span>{space.tagline||"A focused place for students to learn together."}</span><button onClick={()=>{void join(space.id);setSpace(null)}} disabled={joined.includes(space.id)}>{joined.includes(space.id)?"Already joined":"Join space"}</button></div></div>}{directoryOpen&&<div className="modal-backdrop" onClick={()=>setDirectoryOpen(false)}><div className="space-modal" onClick={e=>e.stopPropagation()}><button className="modal-x" onClick={()=>setDirectoryOpen(false)} aria-label="Close"><LakshyaIcon name="close" size={18}/></button><p>COMMUNITY MEMBERS</p><h2>Study together</h2><span>{communities.length?`${communities.length} study spaces are available to explore.`:"Explore discussions and connect with students through posts."}</span><div className="member-summary"><b>{posts.length}</b><small>visible discussions</small><b>{communities.length}</b><small>study spaces</small></div><button onClick={()=>setDirectoryOpen(false)}>Done</button></div></div>}{error&&<div className="toast">{error}</div>}
 <style jsx global>{`body{margin:0;background:radial-gradient(circle at 10% 8%,#e5eaff 0,transparent 32%),radial-gradient(circle at 92% 16%,#f0ddff 0,transparent 28%),linear-gradient(135deg,#f4f7ff,#fbf5ff 55%,#effcf9);color:#182132}.community-page{max-width:1180px;margin:auto;padding:22px 18px 90px;position:relative}.community-page:before{content:"";position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle at 8% 12%,#7c8cff18 0,transparent 28%),radial-gradient(circle at 92% 22%,#c46bff18 0,transparent 25%),radial-gradient(circle at 55% 90%,#31d7b018 0,transparent 30%);z-index:-1}.community-header{position:relative;overflow:hidden;display:flex;align-items:flex-end;gap:18px;margin-bottom:16px;padding:24px;border:1px solid #ffffffaa;border-radius:24px;background:linear-gradient(135deg,#ffffffd9,#eef3ffd9 52%,#f8efffd9);backdrop-filter:blur(20px);box-shadow:0 18px 50px #53627f18}.community-header:after{content:"";position:absolute;width:180px;height:180px;border-radius:50%;right:-70px;top:-80px;background:linear-gradient(135deg,#6c7cff55,#c66bff22);filter:blur(3px)}.community-header>div{position:relative;z-index:1}.community-header h1{font-size:34px;letter-spacing:-.055em;margin:0 0 4px}.community-header span{font-size:12px;color:#738096;line-height:1.55}.back{position:relative;z-index:2}.new-post{position:relative;z-index:2;border:0;border-radius:13px;padding:12px 17px;background:linear-gradient(135deg,#566cff,#8d5ce8);color:white;font-weight:900;font-size:11px;box-shadow:0 12px 28px #6370ef35}.header-actions{margin-left:auto;display:flex;gap:8px;position:relative;z-index:3}.notify-btn{position:relative;border:1px solid #dde4ef;border-radius:13px;background:#ffffffb8;padding:10px 13px}.notify-btn i{position:absolute;right:-3px;top:-5px;width:15px;height:15px;border-radius:50%;background:#ff5f87;color:#fff;font-size:8px;font-style:normal;display:grid;place-items:center}.quick-card{border:1px solid #e1e7f1;cursor:pointer;text-align:left;font-family:inherit}.notify-panel,.quick-panel{position:fixed;right:18px;top:80px;z-index:30;width:min(330px,calc(100vw - 36px));padding:17px;border:1px solid #dde4ef;border-radius:18px;background:#fffffff2;backdrop-filter:blur(18px);box-shadow:0 20px 55px #26344b25}.directory-btn{border:1px solid #dde4ef;border-radius:13px;background:#ffffffb8;padding:10px 13px;color:#5264dc;font-weight:900;font-size:10px}.notify-panel span,.quick-panel p{display:block;font-size:10px;color:#778398;line-height:1.6;margin:8px 0}.notify-panel button,.quick-panel button{border:0;border-radius:9px;padding:8px 11px;background:#eef1ff;color:#5264dc;font-weight:800;font-size:9px}.space-name{border:0;background:transparent;color:#4456bf;font-weight:900;font-size:10px;cursor:pointer}.modal-backdrop{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:18px;background:#17223838;backdrop-filter:blur(6px)}.space-modal{position:relative;width:min(390px,100%);padding:24px;border-radius:24px;background:linear-gradient(145deg,#fff,#f4f1ff);box-shadow:0 25px 70px #18243d35}.space-modal h2{margin:5px 0}.space-modal span{display:block;font-size:11px;color:#718096;margin-bottom:18px}.space-modal>button:not(.modal-x){width:100%;border:0;border-radius:12px;padding:12px;background:linear-gradient(135deg,#596cff,#925ce9);color:#fff;font-weight:900}.modal-x{position:absolute;right:14px;top:12px;border:0;background:transparent;font-size:22px}.community-tools{margin:0 0 4px}.search-wrap{display:flex;align-items:center;gap:8px;padding:11px 13px;border:1px solid #e0e6f0;border-radius:14px;background:#ffffffbf;backdrop-filter:blur(12px);box-shadow:0 8px 24px #52617d0b}.search-wrap span{font-size:18px;color:#7b87a0}.search-wrap input{width:100%;border:0;outline:0;background:transparent;font-size:11px;color:#27334a}.topics{display:flex;gap:7px;overflow:auto;padding:9px 0;scrollbar-width:none}.topic{white-space:nowrap;border:1px solid #dde4ef;background:#ffffffaa;color:#718096;border-radius:999px;padding:7px 11px;font-size:9px;font-weight:900}.topic.active{border-color:#cbd3ff;background:#eef1ff;color:#5365df}.more-wrap{position:relative}.post-menu{position:absolute;right:0;top:32px;z-index:8;min-width:125px;padding:5px;border:1px solid #dfe5ef;border-radius:11px;background:#fff;box-shadow:0 12px 30px #26344b20}.post-menu button{display:block;width:100%;text-align:left;border:0;background:transparent;border-radius:7px;padding:8px;font-size:9px;font-weight:800;color:#4f5e75}.post-menu button:hover{background:#f1f4f9}.community-quick{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:0 0 16px}.quick-card{display:flex;align-items:center;gap:10px;min-width:0;padding:12px 13px;border:1px solid #e1e7f1;border-radius:16px;background:#ffffffb8;backdrop-filter:blur(12px);box-shadow:0 8px 25px #52617d0d;transition:transform .2s ease,box-shadow .2s ease,border-color .2s ease}.quick-card:hover{transform:translateY(-2px);box-shadow:0 13px 30px #52617d18;border-color:#cbd4ff}.quick-card.active{background:linear-gradient(135deg,#eef1ff,#f8f0ff);border-color:#cfd5ff}.quick-icon{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;flex:none;background:linear-gradient(135deg,#dfe6ff,#f0ddff);color:#5969dc;font-size:15px;font-weight:900}.quick-card b,.quick-card small{display:block}.quick-card b{font-size:10px;color:#27334a}.quick-card small{font-size:8px;color:#8792a3;margin-top:3px}.layout{display:grid;grid-template-columns:minmax(0,1fr) 292px;gap:18px}.composer,.post,.side-card{border:1px solid #e0e7f1;background:linear-gradient(145deg,#ffffffd9,#f7faffd9);backdrop-filter:blur(18px);box-shadow:0 14px 38px #51627d12}.composer{border-radius:20px;padding:16px}.post{border-radius:20px;padding:18px;margin-bottom:12px}.side-card{border-radius:20px;padding:18px;margin-bottom:12px}.feed-tabs{height:54px;gap:8px;display:flex;align-items:center;border-bottom:1px solid #e5eaf2;margin-bottom:12px}.feed-tab{border:0;background:transparent;color:#7b8799;font:inherit;font-size:10px;font-weight:900;padding:10px 8px;cursor:pointer;border-bottom:2px solid transparent}.feed-tab.active{color:#5264dc;border-bottom-color:#6574e8}.post-text{cursor:pointer}.member-summary{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:16px 0}.member-summary b{font-size:24px;color:#566cff}.member-summary small{font-size:9px;color:#7b8799}.post-detail .detail-text{margin:15px 0 20px;padding:14px;border-radius:14px;background:#f5f7fc;color:#3f4b61;font-size:12px;line-height:1.7}.post-detail>button:not(.modal-x){width:100%;border:0;border-radius:12px;padding:12px;background:linear-gradient(135deg,#596cff,#925ce9);color:#fff;font-weight:900}.tag{background:linear-gradient(135deg,#edf1ff,#f6ecff);border:1px solid #e1e3ff}.actions{border-top-color:#e5eaf2}.action{transition:background .18s ease,transform .18s ease}.action:active{transform:scale(.97)}.side-card h2{letter-spacing:-.025em}.toast{backdrop-filter:blur(14px)}@media(max-width:760px){.directory-btn{display:none}.community-page{padding:12px 11px 70px}.community-header{padding:18px;border-radius:20px;align-items:stretch}.community-header h1{font-size:28px}.community-quick{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:3px}.quick-card{min-width:175px;scroll-snap-align:start}.layout{grid-template-columns:1fr}.layout aside{display:none}}.community-header{min-height:210px}.community-header>div:nth-child(2){flex:1;min-width:0}.community-header>div:nth-child(2)>p{margin:0 0 8px;font-size:10px;font-weight:900;letter-spacing:.16em;color:#6470c9}.back{align-self:flex-start;text-decoration:none;color:#44506a;font-size:11px;font-weight:800;padding:9px 11px;border-radius:11px;background:#ffffff9e;border:1px solid #e2e7f1}.composer{display:grid;grid-template-columns:36px minmax(0,1fr);gap:10px;align-items:start}.composer .avatar{grid-row:1 / span 2}.composer textarea{width:100%;min-height:92px;resize:vertical;box-sizing:border-box;border:1px solid #dfe5f1;border-radius:15px;padding:14px 15px;outline:none;background:#ffffffd9;color:#253149;font:500 13px/1.55 inherit;box-shadow:inset 0 1px 0 #fff;transition:border-color .2s,box-shadow .2s}.composer textarea::placeholder{color:#929caf}.composer textarea:focus{border-color:#a9b5ff;box-shadow:0 0 0 4px #7180ff14}.media-upload{grid-column:2;margin-top:1px}.media-upload .storage-uploader{display:block}.media-upload .storage-drop{border:1px dashed #c8d0e2;background:linear-gradient(135deg,#f8f9ff,#fbf5ff);border-radius:15px;padding:16px 12px;min-height:90px;box-sizing:border-box}.media-upload .storage-icon{background:linear-gradient(135deg,#596cff,#a04de8);box-shadow:0 8px 18px #6d63e52b}.media-upload .storage-drop strong{font-size:12px;color:#313c55}.media-upload .storage-drop small{font-size:9px;color:#7e899d}.composer-foot{grid-column:2;display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:2px}.composer-foot span{font-size:10px;color:#65718a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.composer-foot button{border:0;border-radius:11px;padding:10px 17px;background:linear-gradient(135deg,#566cff,#925be9);color:#fff;font:800 11px inherit;box-shadow:0 8px 20px #6670e52b;cursor:pointer}.composer-foot button:disabled{opacity:.55;cursor:wait}.avatar{width:36px;height:36px;border-radius:12px;display:grid;place-items:center;flex:none;background:linear-gradient(135deg,#596cff,#b34fdc);color:#fff;font-weight:900;font-size:13px;box-shadow:0 7px 16px #6571df2b}.post-head{display:flex;align-items:center;gap:9px;min-width:0}.avatar-link{text-decoration:none}.author{min-width:0;flex:1}.author b{display:block;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#1f2940}.author small{display:block;margin-top:3px;font-size:9px;color:#8792a5}.follow{border:1px solid #dce2ef;border-radius:9px;background:#fff;padding:7px 10px;color:#5666d6;font:800 9px inherit;cursor:pointer}.follow.following{background:#eef1ff;border-color:#ccd4ff}.more{width:32px;height:32px;border:0;border-radius:10px;background:#f2f4f9;color:#65718a;display:grid;place-items:center;cursor:pointer}.tag{display:inline-flex;margin:13px 0 8px;padding:6px 9px;border-radius:999px;font-size:8px;font-weight:900;color:#5d62bb;letter-spacing:.05em}.post-text{margin:0 0 12px;color:#3e4b63;font-size:12px;line-height:1.65}.actions{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:12px;padding-top:10px;border-top:1px solid #e6eaf2}.action{min-width:0;border:1px solid transparent;border-radius:11px;background:#f7f8fb;color:#65718a;display:flex;align-items:center;justify-content:center;gap:5px;padding:9px 7px;cursor:pointer;font:700 10px inherit}.action:hover{background:#eef1ff;color:#5364dc;border-color:#dce2ff}.action.liked{color:#d84d76;background:#fff0f5}.action em{font-style:normal}.comments{margin-top:10px;padding:11px;border-radius:13px;background:#f7f8fc}.comment-list{display:grid;gap:8px}.comment{display:flex;gap:8px;font-size:9px}.comment-avatar{width:25px;height:25px;border-radius:8px;background:#e5e9ff;color:#5968d7;display:grid;place-items:center;font-weight:900;flex:none}.comment b,.comment span{display:block}.comment b{color:#3e4a62}.comment span{color:#788499;margin-top:2px;line-height:1.4}.comment-box{display:flex;gap:7px;margin-top:9px}.comment-box input{min-width:0;flex:1;border:1px solid #dde4ef;border-radius:10px;padding:9px 10px;background:#fff;outline:none;font:500 10px inherit}.comment-box button{width:34px;border:0;border-radius:10px;background:#596cff;color:#fff;display:grid;place-items:center}.side-card p{margin:0 0 7px;font-size:8px;font-weight:900;letter-spacing:.14em;color:#7c86a0}.side-card h2{font-size:17px;margin:0 0 12px;color:#27334b}.discover-link{display:block;padding:10px 0;border-bottom:1px solid #edf0f5;color:#5968d7;text-decoration:none;font-size:10px;font-weight:800}.space{display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid #edf0f5}.space>button:last-child{border:1px solid #dce2ef;border-radius:8px;background:#fff;padding:6px 8px;color:#5968d7;font-size:8px;font-weight:900}.create{display:flex;gap:6px;margin-top:12px}.create input{min-width:0;flex:1;border:1px solid #dfe5ef;border-radius:9px;padding:8px;background:#fff;outline:none;font-size:9px}.create button{border:0;border-radius:9px;padding:8px 9px;background:#596cff;color:#fff;font-size:8px;font-weight:900}.safety small{display:block;color:#7c879a;font-size:9px;line-height:1.6}.toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:100;padding:10px 14px;border:1px solid #dce2ef;border-radius:12px;background:#ffffffec;color:#3e4b63;font-size:10px;font-weight:800;box-shadow:0 15px 35px #26344b22}.member-summary{grid-template-columns:1fr 1fr}.post-menu button{cursor:pointer}.post-menu button:hover{background:#f0f2ff;color:#5666d6}@media(max-width:760px){.community-header{min-height:0;display:grid;grid-template-columns:1fr auto}.community-header .back{grid-column:1 / -1;width:max-content}.community-header>div:nth-child(2){grid-column:1 / -1}.header-actions{grid-column:2;grid-row:2}.community-header h1{font-size:30px}.composer{grid-template-columns:32px minmax(0,1fr)}.composer textarea{min-height:86px;font-size:12px}.media-upload,.composer-foot{grid-column:1 / -1}.composer-foot{padding-left:42px}.post{padding:14px}.actions{gap:4px}.action{font-size:9px;padding:8px 4px}.action em{display:inline}.community-page{padding-bottom:88px}}.community-page,.community-page *{box-sizing:border-box}.community-page{width:100%;max-width:100%;overflow-x:hidden}.layout,.layout>section,.layout aside,.composer,.post,.side-card,.community-tools,.community-quick{min-width:0;max-width:100%}.community-header span{display:block;max-width:560px;line-height:1.65}.community-quick{min-width:0}.quick-card{min-width:0}.composer{width:100%;overflow:hidden}.media-upload{min-width:0;width:100%;overflow:hidden}.media-upload .storage-drop{max-width:100%;overflow:hidden}.media-upload .storage-drop small{display:block;width:100%;white-space:normal;overflow:hidden}.storage-uploader{min-width:0;max-width:100%}.storage-list,.storage-item{min-width:0;max-width:100%}.post{overflow:hidden}.post>*,.post .media-grid{max-width:100%;min-width:0}.feed-tabs{max-width:100%;overflow-x:auto;scrollbar-width:none}.feed-tabs::-webkit-scrollbar,.topics::-webkit-scrollbar{display:none}.media-grid{width:100%;min-width:0;max-width:100%;overflow:hidden}.media-grid:has(.media-tile:only-child) .media-tile{aspect-ratio:16/9}.media-tile{min-width:0;width:100%;max-width:100%}.media-tile video{background:#0d1422}.community-page{padding-bottom:150px}@media(max-width:760px){.community-page{padding:8px 10px 150px}.community-header{width:100%;overflow:hidden}.community-header>div:nth-child(2){min-width:0}.community-header h1{max-width:100%;overflow-wrap:anywhere}.community-header span{font-size:13px}.community-quick{width:100%;gap:8px}.quick-card{flex:0 0 175px}.layout{width:100%}.composer{padding:13px}.composer textarea{width:100%;max-width:100%}.composer-foot{width:100%;min-width:0}.composer-foot span{max-width:62%}.post{width:100%;margin-bottom:10px}.actions{width:100%}.action{min-width:0}.search-wrap{width:100%;min-width:0}.search-wrap input{min-width:0}.media-grid:has(.media-tile:only-child) .media-tile{aspect-ratio:16/9}.media-modal-content{padding:8px}.media-modal-content video,.media-modal-content img{max-width:100%;max-height:calc(100vh - 70px)}}.community-empty{padding:13px 0 16px;display:grid;gap:7px}.community-empty .empty-symbol{width:38px;height:38px;border-radius:13px;display:grid;place-items:center;background:linear-gradient(135deg,#e4e9ff,#f5ddff);color:#6659d8}.community-empty b{font-size:11px;color:#34415a}.community-empty small{font-size:10px;color:#7c879a;line-height:1.6}.community-empty+.create{margin-top:4px}
/* Community professional refresh: vivid learning network, not a blank template */
.community-page{background:radial-gradient(ellipse at 5% 0%,#dce7ff 0,transparent 34%),radial-gradient(ellipse at 95% 4%,#f5dfff 0,transparent 30%),radial-gradient(ellipse at 75% 85%,#d7fff0 0,transparent 30%),linear-gradient(135deg,#f8f9ff,#fdf7ff 48%,#f2fffb);border-radius:0}
.community-header{background:linear-gradient(118deg,#fff 0%,#edf0ff 37%,#f8eaff 72%,#e8fbff 100%);border-color:#ffffff;box-shadow:0 18px 50px #5d62be1b}
.community-header:after{width:250px;height:250px;right:-75px;top:-125px;background:linear-gradient(135deg,#7c73ff66,#ed73ca44,#5ed6db55)}
.community-header>div:nth-child(2)>p{color:#7954d8}
.community-header h1{background:linear-gradient(100deg,#354fc7,#8851df 52%,#dc579d);-webkit-background-clip:text;background-clip:text;color:transparent}
.community-quick .quick-card:nth-child(1){background:linear-gradient(140deg,#fff,#e9edff);border-color:#dce1ff}
.community-quick .quick-card:nth-child(2){background:linear-gradient(140deg,#fff,#f8eaff);border-color:#f0dcff}
.community-quick .quick-card:nth-child(3){background:linear-gradient(140deg,#fff,#e4fbf4);border-color:#d1f3e6}
.community-quick .quick-card:nth-child(4){background:linear-gradient(140deg,#fff,#fff1df);border-color:#ffe5c3}
.community-quick .quick-card:nth-child(1) .quick-icon{background:linear-gradient(135deg,#cdd8ff,#e3d8ff);color:#4f5ed4}
.community-quick .quick-card:nth-child(2) .quick-icon{background:linear-gradient(135deg,#f2d5ff,#ffd8eb);color:#ad4eb7}
.community-quick .quick-card:nth-child(3) .quick-icon{background:linear-gradient(135deg,#c8f5e5,#b8e9ff);color:#148c78}
.community-quick .quick-card:nth-child(4) .quick-icon{background:linear-gradient(135deg,#ffe1b5,#ffd9e4);color:#c16a35}
.composer{border-color:#e0e3ff;background:linear-gradient(135deg,#fff,#f8f6ff 70%,#f0fbff);box-shadow:0 16px 36px #6268c515}
.composer:focus-within{border-color:#b7bfff;box-shadow:0 16px 36px #6268c51c,0 0 0 3px #8d8cff12}
.composer-foot button,.new-post{background:linear-gradient(105deg,#4d61e9,#8854e8 58%,#d35db7);box-shadow:0 10px 24px #775ce63b}
.media-upload .storage-drop{background:linear-gradient(110deg,#f0f3ff,#fff0fb,#effdfa);border-color:#c7c7fa}
.community-tools .search-wrap{background:linear-gradient(110deg,#fff,#f5f6ff);border-color:#e1e2fa}
.topic{background:linear-gradient(145deg,#fff,#f7f8ff);border-color:#e0e3f5}
.topic.active,.feed-tab.active{color:#654ed4}
.topic.active{background:linear-gradient(110deg,#e7eaff,#f5e6ff);border-color:#c9c8ff}
.feed-tabs{border-bottom-color:#e0e3f4}
.feed-tab.active{border-bottom-color:#9a61ed}
.post{background:linear-gradient(145deg,#fff,#fcfbff 62%,#f3faff);border-color:#e5e3f7;box-shadow:0 12px 30px #52617d10;transition:transform .18s ease,box-shadow .18s ease}
.post:hover{box-shadow:0 17px 38px #52617d17;border-color:#d7d5fa}
.post:nth-of-type(3n+1) .tag{background:linear-gradient(100deg,#e5ebff,#f1e6ff);color:#5c58c8;border-color:#dedbff}
.post:nth-of-type(3n+2) .tag{background:linear-gradient(100deg,#def8ee,#e5f6ff);color:#198b78;border-color:#d0f1e7}
.post:nth-of-type(3n) .tag{background:linear-gradient(100deg,#fff0d9,#ffe7f0);color:#b76b43;border-color:#ffe1d2}
.avatar{background:linear-gradient(135deg,#5267ef,#9c56df 65%,#e36db0);box-shadow:0 7px 17px #7a5de32b}
.action{background:linear-gradient(110deg,#f7f8ff,#f9f4ff);border-color:#efedfb}
.action:hover{background:linear-gradient(110deg,#e9edff,#f5e5ff);border-color:#ddd7ff}
.action.liked{background:linear-gradient(110deg,#fff0f5,#ffe4f0);border-color:#ffd5e5;color:#d64c82}
.side-card{background:linear-gradient(145deg,#fff,#f5f6ff 68%,#fff5fb);border-color:#e2e2fa;box-shadow:0 14px 32px #52617d12}
.side-card:first-child{background:linear-gradient(145deg,#fff,#eef1ff 65%,#f8eaff)}
.side-card.safety{background:linear-gradient(145deg,#effbf7,#f3f4ff);border-color:#dceee9}
.discover-link{color:#6757d7}
.space>button:last-child,.create button{background:linear-gradient(110deg,#e8ecff,#f4e5ff);border-color:#dedcff;color:#6351cf}
.community-empty{padding:14px;border:1px dashed #d9d8f7;border-radius:16px;background:linear-gradient(120deg,#fff,#f4f2ff 60%,#f0fbff)}
.community-empty .empty-symbol{width:44px;height:44px;background:linear-gradient(135deg,#cfd9ff,#edceff,#c7f4eb);box-shadow:0 8px 18px #7764d51a}
.notify-panel,.quick-panel{background:linear-gradient(145deg,#fff,#f5f2ff);border-color:#e3defa}
.space-modal{background:linear-gradient(145deg,#fff,#f1f1ff 52%,#fff0fa);border:1px solid #fff}
.search-wrap:focus-within{border-color:#b7baff;box-shadow:0 0 0 3px #7777ed13}
@media(max-width:760px){.community-header{background:linear-gradient(145deg,#fff,#eef0ff 48%,#f9eaff)}.community-quick .quick-card{box-shadow:0 9px 24px #5362a012}.post{border-radius:18px}.side-card{border-radius:18px}}
/* Instagram-inspired Community feed: content-first, touch-friendly, mobile-first */
.story-rail{display:flex;align-items:flex-start;gap:15px;overflow-x:auto;padding:15px 14px;margin:0 0 15px;border:1px solid #e8e4fb;border-radius:20px;background:linear-gradient(115deg,#fff,#f7f3ff 58%,#effbff);box-shadow:0 12px 30px #52617d0b;scrollbar-width:none}
.story-rail::-webkit-scrollbar{display:none}
.story-item{display:flex;flex:0 0 66px;flex-direction:column;align-items:center;gap:6px;min-width:0;padding:0;border:0;background:transparent;cursor:pointer;color:#566078}
.story-item small{display:block;max-width:66px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;font-weight:650}
.story-ring{position:relative;display:grid;place-items:center;width:60px;height:60px;border-radius:50%;padding:3px;background:conic-gradient(#f9b33c,#e94e91,#8756e8,#4f8cff,#f9b33c)}
.story-avatar{display:grid;place-items:center;width:100%;height:100%;border:3px solid white;border-radius:50%;background:linear-gradient(135deg,#dbe4ff,#f4d9ff 60%,#d6fbf1);color:#5149bd;font-weight:900;font-size:18px}
.own-ring{border:0;background:linear-gradient(135deg,#a8b5ff,#e8b5ff,#a6f1df)}
.own-ring i{position:absolute;right:-1px;bottom:0;display:grid;place-items:center;width:21px;height:21px;border:2px solid white;border-radius:50%;background:#5e62df;color:white;font-size:17px;font-style:normal;line-height:1}
.story-tone-1{background:conic-gradient(#49c6b5,#7e77ff,#f1b1d6,#49c6b5)}
.story-tone-2{background:conic-gradient(#ffbd66,#ff6e9f,#8e6af2,#ffbd66)}
.story-tone-3{background:conic-gradient(#66d7ec,#5d78ef,#d38bff,#66d7ec)}
.story-tone-4{background:conic-gradient(#71d6a2,#b6d9ff,#a778ed,#71d6a2)}
.insta-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;padding-top:5px;border-top:0}
.action-cluster{display:flex;align-items:center;gap:15px}
.icon-action{display:grid;place-items:center;width:34px;height:34px;padding:0;border:0;border-radius:10px;background:transparent;color:#46516a;cursor:pointer;transition:transform .15s ease,color .15s ease,background .15s ease}
.icon-action:hover{background:#f0edff;color:#7250d6}
.icon-action:active{transform:scale(.91)}
.icon-action.liked{color:#e64c7c;background:#fff0f5}
.icon-action.saved-action{color:#7555d9;background:#f0edff}
.post-social-proof{display:grid;gap:4px;margin:0 0 8px;padding:0 2px}
.post-social-proof b{font-size:11px;color:#263149}
.post-social-proof span{font-size:10px;color:#8a93a6}
.post .post-text{margin-bottom:10px;overflow-wrap:anywhere}
.post .post-text b{margin-right:5px;color:#29334b}
.post .media-grid{margin:3px -18px 0;width:calc(100% + 36px);max-width:calc(100% + 36px);border-radius:0}
.post .media-grid:has(.media-tile:only-child) .media-tile{aspect-ratio:4/4.3}
@media(max-width:760px){
 .story-rail{gap:13px;padding:13px 10px;margin-bottom:12px;border-radius:17px}
 .story-item{flex-basis:62px}
 .story-ring{width:57px;height:57px}
 .story-item small{max-width:62px;font-size:9px}
 .post{padding:13px 13px 12px}
 .post .media-grid{margin:3px -13px 0;width:calc(100% + 26px);max-width:calc(100% + 26px)}
 .action-cluster{gap:12px}
 .icon-action{width:32px;height:32px}
 .post-social-proof b{font-size:11px}
}

/* Feed-first layout pass: clear hierarchy, less dashboard clutter, better Android sizing */
.community-page{padding:22px clamp(12px,3vw,32px) 120px;background:radial-gradient(ellipse at 5% 0%,#e8edff 0,transparent 35%),radial-gradient(ellipse at 95% 4%,#f8e9ff 0,transparent 31%),linear-gradient(180deg,#f8f9ff,#fbfaff 45%,#f7fffc)}
.community-header{max-width:1120px;margin:0 auto 16px;min-height:150px;padding:22px 24px;border-radius:24px;display:flex;align-items:center;gap:18px}
.community-header>div:nth-child(2){flex:1;min-width:0}
.community-header h1{font-size:clamp(27px,3.2vw,40px);letter-spacing:-.045em;line-height:1.04;margin:0 0 9px}
.community-header>div:nth-child(2)>p{margin-bottom:7px}
.community-header span{font-size:12px;color:#66728a}
.story-rail{max-width:1120px;margin:0 auto 14px;border-radius:18px;background:#fff;border-color:#ebe9f8;box-shadow:0 5px 20px #333a6108}
.community-quick{max-width:1120px;margin:0 auto 14px;gap:8px}
.quick-card{padding:10px 11px;border-radius:14px;box-shadow:none}
.quick-card:hover{transform:translateY(-1px);box-shadow:0 8px 18px #52617d0d}
.quick-icon{width:30px;height:30px;border-radius:10px}
.quick-card b{font-size:11px}
.quick-card small{font-size:9px}
.layout{max-width:1120px;margin:0 auto;grid-template-columns:minmax(0,650px) minmax(230px,280px);justify-content:center;gap:20px;align-items:start}
.layout>section{min-width:0}
.composer{border-radius:18px;background:#fff;border:1px solid #e8e8f2;box-shadow:0 5px 20px #303c6008;backdrop-filter:none;padding:14px}
.composer textarea{min-height:65px;border:0;background:#f7f8fc;box-shadow:none;resize:vertical}
.composer textarea:focus{background:#fff;box-shadow:0 0 0 3px #8174e91a}
.media-upload .storage-drop{min-height:54px;padding:9px 12px;border-radius:12px}
.media-upload .storage-icon{width:28px;height:28px}
.composer-foot{padding-top:4px}
.community-tools{margin-top:14px}
.search-wrap{background:#fff;border-radius:13px;box-shadow:none;backdrop-filter:none}
.topics{padding:10px 0}
.topic{padding:8px 12px;font-size:10px}
.feed-tabs{height:46px;margin-bottom:10px}
.feed-tab{font-size:11px;padding:10px 11px}
.post{background:#fff;border:1px solid #ececf4;border-radius:17px;padding:15px 16px;margin-bottom:12px;box-shadow:0 5px 20px #303c6008;backdrop-filter:none}
.post:hover{transform:none;box-shadow:0 8px 25px #303c600e;border-color:#deddf0}
.post-head{gap:10px}
.post .avatar{flex:0 0 auto}
.post .author b{font-size:12px;color:#263149}
.post .author small{font-size:10px;color:#8b94a7}
.post .follow{border:1px solid #dedbfb;background:#f6f3ff;color:#7050d4;border-radius:9px;padding:7px 10px;font-size:10px;font-weight:800}
.post .follow.following{background:#f4f5f8;border-color:#e6e8ee;color:#727b8d}
.post .tag{display:inline-flex;margin:8px 0 2px;padding:5px 9px;border-radius:7px;font-size:9px;font-weight:800}
.post .post-text{font-size:13px;line-height:1.65;color:#3c465b;margin-top:5px}
.post .media-grid{margin:8px -16px 0;width:calc(100% + 32px);max-width:calc(100% + 32px);overflow:hidden}
.post .media-grid:has(.media-tile:only-child) .media-tile{aspect-ratio:4/4.2}
.post .insta-actions{margin-top:8px}
.post-social-proof{margin-top:0}
.post-social-proof b{font-size:12px}
.post-social-proof span{font-size:11px}
.comments{margin-top:6px}
.comment-box input{font-size:12px}
.side-card{background:#fff;border:1px solid #e9e9f2;border-radius:17px;padding:16px;box-shadow:0 5px 20px #303c6008;backdrop-filter:none}
.side-card p{font-size:9px;letter-spacing:.13em;color:#8c76d7}
.side-card h2{font-size:17px}
.notify-panel,.quick-panel{border-radius:16px;box-shadow:0 18px 50px #303c6020}
@media(max-width:900px){.layout{grid-template-columns:minmax(0,1fr) 235px;gap:12px}.community-header{padding:18px}.community-quick{gap:7px}.quick-card{gap:7px;padding:9px}.quick-card small{display:none}}
@media(max-width:760px){
 .community-page{padding:8px 9px 100px}
 .community-header{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;padding:16px;margin-bottom:10px;border-radius:19px;min-height:0}
 .community-header .back{grid-column:1 / -1;width:max-content}
 .community-header>div:nth-child(2){grid-column:1 / -1;grid-row:2}
 .header-actions{grid-column:2;grid-row:3;align-self:center}
 .community-header h1{font-size:30px}
 .community-header span{font-size:12px;line-height:1.5}
 .story-rail{padding:12px 10px;gap:12px;margin-bottom:10px;border-radius:16px}
 .story-item{flex-basis:58px}
 .story-ring{width:53px;height:53px}
 .story-item small{max-width:58px;font-size:9px}
 .community-quick{display:flex;overflow-x:auto;gap:7px;margin-bottom:10px;padding-bottom:3px}
 .quick-card{flex:0 0 auto;min-width:0;width:auto;gap:7px;padding:8px 10px;border-radius:12px}
 .quick-card b{font-size:10px}
 .quick-card small{display:none}
 .quick-icon{width:27px;height:27px}
 .layout{grid-template-columns:minmax(0,1fr);gap:10px}
 .layout aside{display:none}
 .composer{padding:11px;border-radius:16px;gap:8px}
 .composer textarea{min-height:58px;padding:11px;font-size:12px}
 .media-upload .storage-drop{min-height:46px;padding:7px 9px}
 .media-upload .storage-drop strong{font-size:11px}
 .media-upload .storage-drop small{font-size:9px}
 .composer-foot{padding-left:0;grid-column:1 / -1}
 .composer-foot span{font-size:9px;max-width:70%}
 .composer-foot button{padding:9px 15px}
 .community-tools{margin-top:10px}
 .topics{gap:6px;padding:8px 0}
 .topic{padding:7px 10px;font-size:9px}
 .feed-tabs{height:43px;gap:4px;margin-bottom:9px}
 .feed-tab{font-size:10px;padding:9px 8px;white-space:nowrap}
 .post{padding:12px 12px 10px;border-radius:15px;margin-bottom:9px}
 .post .media-grid{margin:7px -12px 0;width:calc(100% + 24px);max-width:calc(100% + 24px)}
 .post .post-text{font-size:12px;line-height:1.65}
 .post .tag{margin-top:7px}
 .action-cluster{gap:8px}
 .icon-action{width:32px;height:32px}
 .post-social-proof b{font-size:11px}
 .post-social-proof span{font-size:10px}
}
@media(min-width:761px) and (max-width:1050px){.community-page{padding-left:16px;padding-right:16px}.layout{grid-template-columns:minmax(0,1fr) 240px}}
`}</style></main>
}
