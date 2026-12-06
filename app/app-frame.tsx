"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import LakshyaAI from "./components/lakshya-ai";
import { useAuth } from "../lib/auth-context";
import { LakshyaIcon } from "./components/lakshya-icon";
import { db, firebaseConfigured } from "../lib/firebase";
import {
  DEFAULT_APP_CONFIG,
  getConfiguredOwnerEmail,
  isFeatureEnabledForPath,
  subscribeToAppConfig,
  type AppGlobalConfig,
} from "../lib/admin-config";
import { logoutUser } from "../lib/auth";

type NavItem = [string, string, string];

const primary: NavItem[] = [
  ["home", "Dashboard", "/"],
  ["book", "Study", "/study"],
  ["practice", "Practice", "/practice"],
  ["timer", "Focus Mode", "/focus"],
  ["note", "Notes", "/notes"],
  ["chart", "Analytics", "/analytics"],
];
const social: NavItem[] = [
  ["users", "Community", "/community"],
  ["user-plus", "Friends", "/friends"],
  ["message", "Messages", "/messages"],
  ["groups", "Study Groups", "/groups"],
];
const extra: NavItem[] = [
  ["target", "Goals", "/goals"],
  ["refresh", "Revision", "/revision"],
  ["trophy", "Achievements", "/achievements"],
  ["bell", "Notifications", "/notifications"],
  ["briefcase", "Career", "/career"],
  ["music", "Music", "/music"],
];

function PremiumNavIcon({ type }: { type: "home" | "study" | "practice" | "ai" | "community" | "career" | "music" }) {
  const map = {
    home: "home",
    study: "book",
    practice: "practice",
    ai: "sparkles",
    community: "users",
    career: "briefcase",
    music: "music",
  } as const;
  return <LakshyaIcon name={map[type]} size={22} />;
}

export default function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, profile, loading } = useAuth();
  const [guest, setGuest] = useState(() => typeof window !== "undefined" && window.localStorage.getItem("lakshya_guest_mode") === "true");
  const [appConfig, setAppConfig] = useState<AppGlobalConfig>(DEFAULT_APP_CONFIG);
  const [dismissedAnnouncement, setDismissedAnnouncement] = useState(false);
  const [rtdbSuspended, setRtdbSuspended] = useState(false);
  const [isTrustedAdmin, setIsTrustedAdmin] = useState(false);
  const isAuthRoute = pathname === "/auth" || pathname.startsWith("/auth/");
  const isProfileRoute = pathname === "/profile";

  useEffect(() => {
    if (typeof window !== "undefined") {
      setGuest(window.localStorage.getItem("lakshya_guest_mode") === "true");
    }
  }, []);

  useEffect(() => subscribeToAppConfig(setAppConfig), []);

  useEffect(() => {
    if (!user || !firebaseConfigured) {
      setRtdbSuspended(false);
      setIsTrustedAdmin(false);
      return;
    }
    let active = true;
    const stopSusp = onSnapshot(
      doc(db, "users", user.uid),
      (snap) => {
        if (active) setRtdbSuspended(Boolean(snap.exists() && snap.data()?.suspended === true));
      },
      () => {
        if (active) setRtdbSuspended(false);
      },
    );
    const stopAdmin = onSnapshot(
      doc(db, "admins", user.uid),
      (snap) => {
        if (active) setIsTrustedAdmin(snap.exists());
      },
      () => undefined,
    );
    return () => {
      active = false;
      stopSusp();
      stopAdmin();
    };
  }, [user]);

  useEffect(() => {
    if (!appConfig.allowGuestMode && guest && typeof window !== "undefined") {
      window.localStorage.removeItem("lakshya_guest_mode");
      setGuest(false);
    }
  }, [appConfig.allowGuestMode, guest]);

  useEffect(() => {
    if (loading || user || isAuthRoute) return;

    const storedGuest =
      appConfig.allowGuestMode &&
      typeof window !== "undefined" &&
      window.localStorage.getItem("lakshya_guest_mode") === "true";

    if (storedGuest) {
      if (!guest) setGuest(true);
      return;
    }

    if (!guest || !appConfig.allowGuestMode) {
      router.replace(`/auth/sign-in?next=${encodeURIComponent(pathname || "/")}`);
    }
  }, [loading, user, guest, isAuthRoute, pathname, router, appConfig.allowGuestMode]);

  const ownerEmail = getConfiguredOwnerEmail();
  const isOwnerUser = Boolean(
    user &&
      ((user.email && user.email.trim().toLowerCase() === ownerEmail && user.emailVerified) ||
        isTrustedAdmin),
  );
  const isSuspended = !isOwnerUser && (rtdbSuspended || Boolean(profile?.suspended));

  if (isAuthRoute) return <>{children}</>;
  if (loading || (!user && !guest)) {
    return (
      <main className="auth-splash">
        <div className="auth-orbit">
          <img src="/lakshya-mark.svg" alt="Lakshya" />
        </div>
        <b>{loading ? "Restoring your session…" : "Opening secure sign in…"}</b>
        <span>Please wait a moment.</span>
      </main>
    );
  }

  if (isSuspended) {
    return (
      <main className="simple-page" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <section className="panel" style={{ maxWidth: 480, textAlign: "center" }}>
          <div className="empty-icon" style={{ margin: "0 auto 12px" }}>
            <LakshyaIcon name="lock" size={22} />
          </div>
          <p className="eyebrow">ACCOUNT RESTRICTED</p>
          <h2 style={{ margin: "6px 0" }}>Your account access is paused</h2>
          <p className="muted">
            This account has been temporarily suspended by the administrator. Sign out or contact support if you believe
            this was a mistake.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 16 }}>
            <button
              type="button"
              className="primary"
              onClick={async () => {
                await logoutUser().catch(() => null);
                router.replace("/auth/sign-in");
              }}
            >
              Sign out
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (appConfig.maintenanceMode && !isOwnerUser && !isProfileRoute) {
    return (
      <main className="simple-page" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <section className="panel" style={{ maxWidth: 520, textAlign: "center" }}>
          <div className="empty-icon" style={{ margin: "0 auto 12px" }}>
            <LakshyaIcon name="shield" size={22} />
          </div>
          <p className="eyebrow">SCHEDULED MAINTENANCE</p>
          <h2 style={{ margin: "6px 0" }}>Lakshya is upgrading right now</h2>
          <p className="muted">{appConfig.maintenanceMessage}</p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 16 }}>
            <Link href="/profile?tab=admin" className="secondary">
              <LakshyaIcon name="shield" size={14} /> Owner Access
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const active = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(href));
  const rawNav: NavItem[] = [["sparkles", "Lakshya AI", "/ai"], ...primary, ...extra, ...social];
  const nav = rawNav.filter(([, , href]) => isOwnerUser || isFeatureEnabledForPath(href, appConfig.features).allowed);
  const routeCheck = isFeatureEnabledForPath(pathname || "/", appConfig.features);
  const moduleBlocked = !isOwnerUser && !routeCheck.allowed;

  return (
    <div className="app-frame">
      <aside className="frame-sidebar">
        <Link href="/" className="frame-brand">
          <img src="/lakshya-mark.svg" alt="" />
          <div>
            <strong>Lakshya</strong>
            <small>STUDY OS</small>
          </div>
        </Link>

        <nav aria-label="Main navigation">
          {nav.map(([icon, label, href]) => (
            <Link key={href} href={href} className={active(href) ? "frame-nav active" : "frame-nav"} aria-current={active(href) ? "page" : undefined}>
              <b><LakshyaIcon name={icon} size={19} /></b>
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="frame-bottom">
          <Link href="/settings" className={active("/settings") ? "frame-nav active" : "frame-nav"}>
            <b><LakshyaIcon name="settings" size={19} /></b>
            <span>Settings</span>
          </Link>

          <div className="frame-streak">
            <LakshyaIcon name="chart" size={17} />
            <span>
              <b>Your progress</b>
              <small>Built from your activity.</small>
            </span>
          </div>
        </div>
      </aside>

      <div className="frame-content">
        <header className="frame-topbar">
          <Link href="/" className="frame-mobile-brand">
            <img src="/lakshya-mark.svg" alt="" />
            <b>Lakshya</b>
          </Link>

          <Link href="/study" className="frame-search" aria-label="Browse study chapters and practice">
            <LakshyaIcon name="search" size={15} />
            <span>Browse chapters, notes and questions...</span>
          </Link>

          <div className="frame-actions">
            {(isOwnerUser || appConfig.features.aiTutor) && (
              <Link href="/ai" className="frame-premium-top">
                <LakshyaIcon name="sparkles" size={15} /> Ask AI
              </Link>
            )}
            <Link href="/premium" className="frame-premium-top">
              <LakshyaIcon name="crown" size={15} /> Premium
            </Link>
            <Link href="/notifications" className="frame-icon" aria-label="Notifications">
              <LakshyaIcon name="bell" size={19} />
            </Link>
            {!user && <span className="frame-guest-badge" aria-label="Guest mode">Guest</span>}
            <Link href="/profile" className="frame-avatar" aria-label={user?.displayName || "Profile"}>{user?.displayName?.trim().charAt(0).toUpperCase() || "G"}</Link>
          </div>
        </header>

        {appConfig.announcementEnabled && appConfig.announcementText && !dismissedAnnouncement && (
          <div style={{ maxWidth: 1240, margin: "14px auto 0", padding: "0 20px" }}>
            <section className="notice-card" style={{ marginBottom: 0 }}>
              <div>
                <strong>
                  <LakshyaIcon name="bell" size={14} /> {appConfig.announcementTitle || "Announcement"}
                </strong>
                <p>{appConfig.announcementText}</p>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {appConfig.announcementLink && appConfig.announcementLink.startsWith("/") && (
                  <Link href={appConfig.announcementLink} className="primary">
                    Open <LakshyaIcon name="arrow-right" size={13} />
                  </Link>
                )}
                <button type="button" className="secondary" onClick={() => setDismissedAnnouncement(true)}>
                  Dismiss
                </button>
              </div>
            </section>
          </div>
        )}

        {pathname === "/" && (isOwnerUser || appConfig.features.music) && (
          <section className="home-music-promo-wrap" aria-label="Lakshya Music">
            <Link href="/music" className="home-music-promo">
              <span className="home-music-promo-art" aria-hidden="true"><LakshyaIcon name="music" size={22} /></span>
              <span className="home-music-promo-copy"><small>YOUR SOUNDTRACK</small><strong>Study with your vibe.</strong><em>Explore songs, search artists and play previews — powered by Lakshya Music.</em></span>
              <span className="home-music-promo-action">Open Music <LakshyaIcon name="arrow-right" size={14} /></span>
            </Link>
          </section>
        )}

        {moduleBlocked ? (
          <main className="simple-page">
            <section className="panel" style={{ maxWidth: 560, margin: "24px auto", textAlign: "center" }}>
              <div className="empty-icon" style={{ margin: "0 auto 12px" }}>
                <LakshyaIcon name="lock" size={22} />
              </div>
              <p className="eyebrow">MODULE PAUSED</p>
              <h2>{routeCheck.moduleName || "This module"} is currently paused</h2>
              <p className="muted">The administrator has temporarily disabled this section.</p>
              <Link href="/" className="primary" style={{ marginTop: 12 }}>
                Back to Dashboard
              </Link>
            </section>
          </main>
        ) : (
          children
        )}
      </div>

      <nav className="frame-mobile-nav" aria-label="Mobile navigation">
        {([
          ["home", "Home", "/"],
          ["study", "Study", "/study"],
          ["practice", "Practice", "/practice"],
          ["ai", "AI", "/ai"],
          ["community", "Community", "/community"],
          ["music", "Music", "/music"],
        ] as const)
          .filter(([, , href]) => isOwnerUser || isFeatureEnabledForPath(href, appConfig.features).allowed)
          .map(([type, label, href]) => (
            <Link key={href} href={href} className={active(href) ? "active" : ""} aria-current={active(href) ? "page" : undefined}>
              <b><PremiumNavIcon type={type} /></b>
              <small>{label}</small>
            </Link>
          ))}
      </nav>

      {(isOwnerUser || appConfig.features.aiTutor) && <LakshyaAI />}
    </div>
  );
}
