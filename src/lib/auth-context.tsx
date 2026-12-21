import { onAuthStateChanged, type User } from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  auth,
  deleteAuthUser,
  reauthenticateWithGoogle,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from "./firebase";
import {
  clearUserPersonalData,
  deleteUserAccountData,
  resolveUserRoles,
  upsertUserProfile,
  type AdminTier,
  type HospitalStaffLinkRecord,
} from "./firestore-service";

type AuthContextValue = {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  signingIn: boolean;
  adminTier: AdminTier;
  isAdmin: boolean;
  isPrimaryAdmin: boolean;
  isSecondaryAdmin: boolean;
  staffLink: HospitalStaffLinkRecord | null;
  rolesReady: boolean;
  refreshRoles: () => Promise<void>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  clearPersonalData: () => Promise<{ deletedCount: number }>;
  deleteAccount: () => Promise<{ deletedCount: number }>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [adminTier, setAdminTier] = useState<AdminTier>("none");
  const [staffLink, setStaffLink] = useState<HospitalStaffLinkRecord | null>(null);
  const [rolesReady, setRolesReady] = useState(false);
  const roleRequestIdRef = useRef(0);

  const loadRoles = useCallback(async (nextUser: User | null) => {
    const requestId = ++roleRequestIdRef.current;
    if (!nextUser || !nextUser.emailVerified || !nextUser.email) {
      setAdminTier("none");
      setStaffLink(null);
      setRolesReady(true);
      return;
    }
    try {
      await upsertUserProfile(nextUser);
      const roles = await resolveUserRoles(nextUser);
      if (roleRequestIdRef.current !== requestId) return;
      setAdminTier(roles.adminTier);
      setStaffLink(roles.staffLink);
    } catch (err) {
      if (roleRequestIdRef.current !== requestId) return;
      console.error("Failed to resolve user roles:", err);
      setAdminTier("none");
      setStaffLink(null);
    } finally {
      if (roleRequestIdRef.current === requestId) {
        setRolesReady(true);
      }
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setRolesReady(false);
      void loadRoles(nextUser);
    });
    return unsubscribe;
  }, [loadRoles]);

  async function refreshRoles() {
    await loadRoles(user);
  }

  async function signIn() {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sign-in did not complete.";
      if (!msg.includes("popup-closed-by-user")) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  }

  async function signOut() {
    setAuthError(null);
    try {
      await signOutUser();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Could not sign out.");
    }
  }

  async function clearPersonalData(): Promise<{ deletedCount: number }> {
    if (!user || !user.emailVerified) {
      throw new Error("Please sign in first.");
    }
    return clearUserPersonalData(user.uid);
  }

  async function deleteAccount(): Promise<{ deletedCount: number }> {
    if (!user || !user.emailVerified) {
      throw new Error("Please sign in first.");
    }
    if (adminTier === "primary") {
      throw new Error("Primary Admin account cannot be self-deleted from inside the app.");
    }
    try {
      await reauthenticateWithGoogle(user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("popup-closed-by-user")) {
        throw new Error(
          "Google re-authentication was cancelled. Your account and data were not changed.",
        );
      }
      throw new Error(
        "Could not re-verify your Google account. Your account and data were not changed.",
      );
    }
    const result = await deleteUserAccountData(user.uid);
    await deleteAuthUser(user);
    setAdminTier("none");
    setStaffLink(null);
    return result;
  }

  const isAdmin = adminTier !== "none";
  const isPrimaryAdmin = adminTier === "primary";
  const isSecondaryAdmin = adminTier === "secondary";

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authError,
        signingIn,
        adminTier,
        isAdmin,
        isPrimaryAdmin,
        isSecondaryAdmin,
        staffLink,
        rolesReady,
        refreshRoles,
        signIn,
        signOut,
        clearPersonalData,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useFirebaseAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useFirebaseAuth must be used inside FirebaseAuthProvider");
  }
  return ctx;
}
