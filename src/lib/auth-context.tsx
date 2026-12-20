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
import { auth, signInWithGoogle, signOutUser, testFirestoreConnection } from "./firebase";
import {
  resolveUserRoles,
  upsertUserProfile,
  type HospitalStaffLinkRecord,
} from "./firestore-service";

type AuthContextValue = {
  user: User | null;
  authReady: boolean;
  authError: string | null;
  signingIn: boolean;
  isAdmin: boolean;
  staffLink: HospitalStaffLinkRecord | null;
  rolesReady: boolean;
  refreshRoles: () => Promise<void>;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [staffLink, setStaffLink] = useState<HospitalStaffLinkRecord | null>(null);
  const [rolesReady, setRolesReady] = useState(false);
  const roleRequestIdRef = useRef(0);

  const loadRoles = useCallback(async (nextUser: User | null) => {
    const requestId = ++roleRequestIdRef.current;
    if (!nextUser || !nextUser.emailVerified || !nextUser.email) {
      setIsAdmin(false);
      setStaffLink(null);
      setRolesReady(true);
      return;
    }
    try {
      await upsertUserProfile(nextUser);
      const roles = await resolveUserRoles(nextUser);
      if (roleRequestIdRef.current !== requestId) return;
      setIsAdmin(roles.isAdmin);
      setStaffLink(roles.staffLink);
    } catch (err) {
      if (roleRequestIdRef.current !== requestId) return;
      console.error("Failed to resolve user roles:", err);
      setIsAdmin(false);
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

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        authError,
        signingIn,
        isAdmin,
        staffLink,
        rolesReady,
        refreshRoles,
        signIn,
        signOut,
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
