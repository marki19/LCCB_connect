import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from './ThemeContext';
import {
  getSession,
  subscribe,
  type Session,
  type SessionUser as User,
} from '../lib/session';
import { logout } from '../lib/auth';
import { apiJson, ApiError } from '../lib/api';
import { unregisterForPush } from '../lib/push';

type Profile = {
  id: string;
  username: string | null;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  course: string | null;
  year_level: string | null;
  role: string | null;
  skills: string[] | null;
  account_kind?: "school" | "outsider" | null;
  contact_scope?: "public" | "organization" | "private" | null;
  guest_declared_at?: string | null;
  guest_purpose?: string | null;
  guest_affiliation_type?: string | null;
  guest_affiliation_name?: string | null;
  guest_location?: string | null;
  // Identity verification (migration 016). Denormalized auth email + app student_id.
  email?: string | null;
  student_id?: string | null;
  verification_status?: 'unverified' | 'pending' | 'verified' | 'approved' | null;
  verified_at?: string | null;
  // Identity completeness (BE-2): derived server-side from full_name + student_id + department_id + course_id.
  identity_complete?: boolean;
  // Catalog assignment (Messaging_plan.md §3). Null until the user completes
  // their profile; the ids are the authorization source of truth.
  department_id?: string | null;
  course_id?: string | null;
  department_name?: string | null;
  course_name?: string | null;
  message_policy?: string | null;
  contact_email?: string | null;
  facebook_url?: string | null;
  instagram_url?: string | null;
  twitter_url?: string | null;
  relationship_status?: string | null;
  gender?: string | null;
  // Presence (Messaging_plan.md §8). `presence_mode` is the persisted default;
  // the live value is owned by PresenceContext.
  presence_mode?: string | null;
  last_seen_at?: string | null;
  last_seen_visible?: boolean | null;
  note?: string | null;
  note_updated_at?: string | null;
  note_visibility?: "public" | "friends" | "custom" | "private" | null;
  note_audience?: string[];
  // Account sanctions (superadmin console). The API treats an expired
  // `suspended_until` as active, so the screen must check the date.
  suspended_at?: string | null;
  suspended_until?: string | null;
  suspension_reason?: string | null;
  suspended_by?: string | null;
  // Email bounce tracking (migration 021). True when Brevo reports a hard bounce (550).
    email_bounced?: boolean | null;
    bounce_reason?: string | null;
    bounced_at?: string | null;
    created_at?: string | null;
    // Banner dismiss (migration 028). True when user dismisses the identity completion banner.
    profile_banner_dismissed?: boolean | null;
    // Profile completion (migration 028). True when all required fields are present.
    profile_completed?: boolean | null;
  };

type ProfileStatus = "idle" | "loading" | "ready" | "error";

type AuthContextType = { 
  signInAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthNotice: () => void;
  authNotice: string | null;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  profileStatus: ProfileStatus;
  initialized: boolean;
  isGuest: boolean;
};

const AuthContext = createContext<AuthContextType>({ 
  signInAsGuest: async () => {},
  signOut: async () => {},
  refreshProfile: async () => {},
  clearAuthNotice: () => {},
  authNotice: null,
  session: null,
  user: null,
  profile: null,
  profileStatus: "idle",
  initialized: false,
  isGuest: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
    const [user, setUser] = useState<User | null>(null);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [profileStatus, setProfileStatus] = useState<ProfileStatus>("idle");
    const [initialized, setInitialized] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  // One-shot explanation shown on the login screen after the session was ended
  // because the account no longer exists.
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const { resetTheme } = useTheme();
  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);
  const inFlightProfileRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);

  const signInAsGuest = useCallback(async () => {
    // Pure local guest mode: No Supabase user or account needed.
    setIsGuest(true);
    setProfile({
      id: "guest",
      username: "guest",
      full_name: "Guest Visitor",
      avatar_url: null,
      bio: "Browsing projects as a guest visitor.",
      course: null,
      year_level: null,
      role: "guest",
      skills: null,
    });
  }, []);

  const signOut = useCallback(async () => {
    // Drop this device's push token first (while the session still authorizes the
    // request) so a shared device stops getting the previous account's pushes.
    await unregisterForPush();
    setIsGuest(false);
    setSession(null);
    setUser(null);
    setProfile(null);
    setProfileStatus("idle");
    await logout();
    // A new session must not inherit the previous account's appearance.
    await resetTheme();
  }, [resetTheme]);

  const fetchProfile = useCallback((userId: string): Promise<void> => {
    if (inFlightProfileRef.current?.userId === userId) {
      return inFlightProfileRef.current.promise;
    }

    const promise = (async () => {
      setProfileStatus((prev) => (prev === "ready" ? "ready" : "loading"));
      try {
        let data: Profile;
        try {
          data = await apiJson<Profile>(`/users/${userId}`);
        } catch (firstErr) {
          const isTransient =
            !(firstErr instanceof ApiError) || firstErr.status >= 500;
          if (!isTransient) throw firstErr;
          await new Promise((r) => setTimeout(r, 600));
          data = await apiJson<Profile>(`/users/${userId}`);
        }
        const role = data?.role?.toLowerCase().replace(/[-_]/g, "");
        if (
          role === "superadmin" ||
          role === "admin" ||
          role === "faculty" ||
          role === "departmentadmin" ||
          data?.verification_status === "verified"
        ) {
          data.profile_completed = true;
        }
        setProfile(data);
        setProfileStatus("ready");
        return;
      } catch (e) {
      // 404 = the profile is gone. Signup now creates the profile during OTP
      // verification and login refuses profile-less accounts, so this is not a
      // signup in progress: the account was deleted. End the session and say so.
      if (e instanceof ApiError && e.status === 404) {
        setAuthNotice(
          "This account has been deleted. Contact the administrator if you think this is a mistake."
        );
        setProfile(null);
        setProfileStatus("error");
        await logout();
        // Deleted accounts end the session implicitly — reset appearance too.
        await resetTheme();
        return;
      }

      // 401 after refresh retry = expired/revoked session. Clear the zombie
      // session cleanly so RouteGuard returns to login without spamming errors.
      if (e instanceof ApiError && e.status === 401) {
        console.warn("Session expired (401); signing out cleanly.");
        setAuthNotice("Your session expired. Please sign in again.");
        setSession(null);
        setUser(null);
        setProfile(null);
        setProfileStatus("idle");
        await logout();
        await resetTheme();
        return;
      }

      // 429 = transient rate limit — warn without red LogBox spam
      if (e instanceof ApiError && e.status === 429) {
        console.warn("Rate limited fetching profile, please retry shortly.");
        setProfile(null);
        setProfileStatus("error");
        return;
      }

      // Other 4xx (except 404/401/429) = permanent auth/profile error — log with status
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) {
        console.error(`Profile fetch failed (${e.status}):`, e.message);
        setProfile(null);
        setProfileStatus("error");
        return;
      }

      // Network or 5xx = transient — warn without red LogBox spam and keep any loaded profile
      console.warn("Transient failure fetching profile:", e);
      setProfile((prev) => prev ?? null);
      setProfileStatus((prev) => (prev === "ready" ? "ready" : "error"));
    }
    })().finally(() => {
      if (inFlightProfileRef.current?.userId === userId) {
        inFlightProfileRef.current = null;
      }
    });

    inFlightProfileRef.current = { userId, promise };
    return promise;
  }, [resetTheme]);

  const refreshProfile = useCallback(async () => {
    if (user?.id) {
      await fetchProfile(user.id);
    }
  }, [user?.id, fetchProfile]);

  useEffect(() => {
    getSession().then((initialSession) => {
      setSession(initialSession);
      setUser(initialSession?.user ?? null);
      if (initialSession?.user?.id) {
        fetchProfile(initialSession.user.id).finally(() => setInitialized(true));
      } else {
        setProfileStatus("idle");
        setInitialized(true);
      }
    });

    const unsubscribe = subscribe((currentSession) => {
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      if (currentSession?.user?.id) {
        fetchProfile(currentSession.user.id);
      } else {
        setProfile(null);
        setProfileStatus("idle");
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextType>(
    () => ({
      session,
      user,
      profile,
      profileStatus,
      initialized,
      isGuest,
      signInAsGuest,
      signOut,
      refreshProfile,
      authNotice,
      clearAuthNotice,
    }),
    [
      session,
      user,
      profile,
      profileStatus,
      initialized,
      isGuest,
      signInAsGuest,
      signOut,
      refreshProfile,
      authNotice,
      clearAuthNotice,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);