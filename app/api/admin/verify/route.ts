import { NextResponse } from "next/server";
import firebaseAppletConfig from "@/firebase-applet-config.json";

export const runtime = "nodejs";

const DEFAULT_OWNER_EMAIL = "did78994@gmail.com";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const body = (await request.json().catch(() => ({}))) as { idToken?: string };
    const idToken = bearer || (typeof body?.idToken === "string" ? body.idToken.trim() : "");

    if (!idToken) {
      return NextResponse.json({ verified: false, isOwnerEmail: false, error: "Authentication token required." }, { status: 401 });
    }

    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || firebaseAppletConfig.apiKey;
    if (!apiKey) {
      return NextResponse.json(
        { verified: false, isOwnerEmail: false, configured: false, error: "Firebase API key is not configured on this server." },
        { status: 503 },
      );
    }

    const lookup = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        cache: "no-store",
      },
    );

    if (!lookup.ok) {
      return NextResponse.json({ verified: false, isOwnerEmail: false, configured: true, error: "Invalid or expired Firebase token." }, { status: 401 });
    }

    const data = (await lookup.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean; displayName?: string }>;
    };
    const account = data.users?.[0];
    const email = (account?.email || "").trim().toLowerCase();
    const uid = account?.localId || "";
    const emailVerified = Boolean(account?.emailVerified);
    const configuredOwnerEmail = (
      process.env.ADMIN_OWNER_EMAIL ||
      process.env.NEXT_PUBLIC_OWNER_EMAIL ||
      DEFAULT_OWNER_EMAIL
    )
      .trim()
      .toLowerCase();

    const isOwnerEmail = Boolean(email && email === configuredOwnerEmail);

    return NextResponse.json({
      configured: true,
      verified: Boolean(uid),
      uid,
      email,
      emailVerified,
      isOwnerEmail,
      configuredOwnerEmail,
    });
  } catch (error) {
    console.error("Admin verification error", error);
    return NextResponse.json({ verified: false, isOwnerEmail: false, error: "Verification check failed." }, { status: 500 });
  }
}
