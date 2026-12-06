import { NextResponse } from "next/server";
import firebaseAppletConfig from "@/firebase-applet-config.json";
import { validateEmail } from "@/lib/validation";

export const runtime = "nodejs";

const DEFAULT_OWNER_EMAIL = "did78994@gmail.com";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!idToken) {
      return NextResponse.json({ ok: false, error: "Owner authentication token required." }, { status: 401 });
    }

    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || firebaseAppletConfig.apiKey;
    if (!apiKey) {
      return NextResponse.json({ ok: false, error: "Firebase API key is not configured on this server." }, { status: 503 });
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
      return NextResponse.json({ ok: false, error: "Invalid or expired Firebase session." }, { status: 401 });
    }

    const lookupData = (await lookup.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const caller = lookupData.users?.[0];
    const callerEmail = (caller?.email || "").trim().toLowerCase();
    const configuredOwnerEmail = (
      process.env.ADMIN_OWNER_EMAIL ||
      process.env.NEXT_PUBLIC_OWNER_EMAIL ||
      DEFAULT_OWNER_EMAIL
    )
      .trim()
      .toLowerCase();

    if (!caller?.localId || !callerEmail || !caller.emailVerified || callerEmail !== configuredOwnerEmail) {
      return NextResponse.json(
        { ok: false, error: "Only the Permanent Owner account can grant or provision admin access." },
        { status: 403 },
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      email?: unknown;
      displayName?: unknown;
      password?: unknown;
    };

    const emailCheck = validateEmail(body.email);
    if (!emailCheck.ok) {
      return NextResponse.json({ ok: false, error: emailCheck.error }, { status: 400 });
    }

    const targetEmail = emailCheck.value.toLowerCase();
    if (targetEmail === configuredOwnerEmail) {
      return NextResponse.json(
        { ok: false, error: "This email is already the Permanent Root Owner." },
        { status: 400 },
      );
    }

    const displayName =
      typeof body.displayName === "string"
        ? body.displayName.trim().replace(/\s+/g, " ").slice(0, 80)
        : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (password.length > 0 && (password.length < 6 || password.length > 128)) {
      return NextResponse.json(
        { ok: false, error: "Admin password must be between 6 and 128 characters." },
        { status: 400 },
      );
    }

    if (!password) {
      return NextResponse.json({
        ok: true,
        email: targetEmail,
        displayName,
        authAccountCreated: false,
        authAccountExists: false,
        emailPasswordDisabled: false,
        createdUid: "",
        message: `Admin access ready for ${targetEmail} via Google Sign-In.`,
      });
    }

    const signUpRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetEmail,
          password,
          displayName: displayName || undefined,
          returnSecureToken: false,
        }),
        cache: "no-store",
      },
    );

    const signUpJson = (await signUpRes.json().catch(() => ({}))) as {
      localId?: string;
      error?: { message?: string };
    };

    if (signUpRes.ok && signUpJson.localId) {
      return NextResponse.json({
        ok: true,
        email: targetEmail,
        displayName,
        authAccountCreated: true,
        authAccountExists: false,
        emailPasswordDisabled: false,
        createdUid: signUpJson.localId,
        message: `Admin account created for ${targetEmail}. They can unlock the Admin Panel with this Email + Password or Google Sign-In.`,
      });
    }

    const firebaseErrMsg = String(signUpJson.error?.message || "");
    if (firebaseErrMsg.includes("EMAIL_EXISTS")) {
      return NextResponse.json({
        ok: true,
        email: targetEmail,
        displayName,
        authAccountCreated: false,
        authAccountExists: true,
        emailPasswordDisabled: false,
        createdUid: "",
        message: `Admin access granted for ${targetEmail}. This email already has a Firebase account, so they can unlock via Google Sign-In or their existing password.`,
      });
    }

    if (firebaseErrMsg.includes("OPERATION_NOT_ALLOWED") || firebaseErrMsg.includes("ADMIN_ONLY_OPERATION")) {
      return NextResponse.json({
        ok: true,
        email: targetEmail,
        displayName,
        authAccountCreated: false,
        authAccountExists: false,
        emailPasswordDisabled: true,
        createdUid: "",
        message: `Admin access granted for ${targetEmail} (Google Sign-In works immediately). Enable Email/Password in Firebase Console > Authentication > Sign-in method to allow creating password logins from here.`,
      });
    }

    return NextResponse.json(
      { ok: false, error: firebaseErrMsg || "Could not provision admin credentials in Firebase Auth." },
      { status: 400 },
    );
  } catch (error) {
    console.error("Delegated admin provisioning error", error);
    return NextResponse.json({ ok: false, error: "Could not process admin access request." }, { status: 500 });
  }
}
