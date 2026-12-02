"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from "react";
import {
  User,
  UserRole,
  LoginRequest,
  RegisterRequest,
  RegistrationStatusResponse,
  VerifyRegistrationRequest,
  ResendVerificationRequest,
} from "@/types/auth";
import { ApiClientError, authApi } from "@/lib/api-client";

const SESSION_CHANGE_KEY = "studyflow:session-change";

/** Args: none. Input: completed local login/logout. Output: void; notifies other same-origin tabs.
 * Stores only a random change marker, never identity, role, password or tokens. Errors: storage failures ignored. */
function signalSessionChange(): void {
  try { window.localStorage.setItem(SESSION_CHANGE_KEY, crypto.randomUUID()); }
  catch { /* Focus/visibility checks also work when browser storage is unavailable. */ }
}

/** Args: verified Java user. Output: role home route; no side effects or errors. */
function sessionHome(user: User): string {
  return user.role === "ADMIN" ? "/admin/dashboard" : user.role === "TEACHER" ? "/teacher/dashboard" : "/dashboard";
}

export interface AuthContextType {
  user: User | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  login: (credentials: LoginRequest) => Promise<User>;
  register: (data: RegisterRequest) => Promise<RegistrationStatusResponse>;
  verifyRegistration: (data: VerifyRegistrationRequest) => Promise<void>;
  resendVerification: (data: ResendVerificationRequest) => Promise<RegistrationStatusResponse>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Authentication and Session Provider component.
 * Manages user session state and provides auth methods.
 *
 * Contract:
 * - args: children: ReactNode
 * - input: React subtree
 * - output: JSX.Element providing AuthContext
 * - errors: handles login/session fetch errors safely
 *
 * @param {Object} props - Provider props
 * @param {ReactNode} props.children - Child elements
 * @returns {JSX.Element}
 */
export function AuthProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const userRef = useRef<User | null>(null);
  const changingSession = useRef(false);
  const sessionRevision = useRef(0);
  useEffect(() => { userRef.current = user; }, [user]);

  // Initialize session on mount
  useEffect(() => {
    let mounted = true;

    /** Args: none. Input: browser session cookie or a refreshable expired access token.
     * Output: void; restores the current user or clears an invalid session.
     * Errors: API failures are caught and leave the user unauthenticated.
     */
    async function initSession(): Promise<void> {
      const revision = sessionRevision.current;
      try {
        const currentUser = await authApi.getMe();
        if (mounted && revision === sessionRevision.current) {
          setUser(currentUser);
        }
      } catch {
        if (mounted && revision === sessionRevision.current) {
          setUser(null);
        }
      } finally {
        if (mounted && revision === sessionRevision.current) {
          setIsLoading(false);
        }
      }
    }

    void initSession();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    /** Args: none. Input: an API request whose refresh token was rejected by Java.
     * Output: void; clears the user so role guards return to login. Errors: none.
     */
    const onSessionExpired = (): void => { sessionRevision.current++; userRef.current=null; setUser(null); setIsLoading(false); };
    window.addEventListener("studyflow:session-expired", onSessionExpired);
    return () => window.removeEventListener("studyflow:session-expired", onSessionExpired);
  }, []);

  useEffect(() => {
    let active=true;
    let checking=false;
    let checkAgain=false;
    let checkedAt=0;

    /** Args: force skips the 2s focus debounce (default false). Input: current shared cookie via Java /me.
     * Output: Promise<void>; identity changes reload to role home, invalid sessions go to login.
     * No mutation retry, no auth data from storage. Errors: 401/403 clear auth; network/5xx retain state. */
    async function revalidate(force=false): Promise<void> {
      if (!active || changingSession.current || (!userRef.current && !force)) return;
      if (checking) { if(force) checkAgain=true; return; }
      if (!force && Date.now()-checkedAt<2000) return;
      checking=true;checkedAt=Date.now();
      const revision=sessionRevision.current;
      try {
        const current=await authApi.getMe();
        if (!active || changingSession.current || revision!==sessionRevision.current) return;
        const previous=userRef.current;
        if (!previous || previous.id!==current.id || previous.role!==current.role) {
          sessionRevision.current++;userRef.current=current;setUser(current);
          // Reload clears all component/query state from the previous account, including same-role changes.
          window.location.replace(sessionHome(current));
        }
      } catch (cause: unknown) {
        if(active && revision===sessionRevision.current && !changingSession.current &&
          cause instanceof ApiClientError && (cause.status===401 || cause.status===403)) {
          const hadUser=!!userRef.current;
          sessionRevision.current++;userRef.current=null;setUser(null);
          if(hadUser) window.location.replace("/login");
        }
      } finally {
        checking=false;
        if(active && checkAgain) { checkAgain=false;void revalidate(true); }
      }
    }

    /** Args: none. Output: void; checks cookie when the tab regains focus. Errors: handled by revalidate. */
    const onFocus=():void=>{void revalidate();};
    /** Args: none. Output: void; checks only when visible. Errors: handled by revalidate. */
    const onVisible=():void=>{if(document.visibilityState==="visible") void revalidate();};
    /** Args: browser storage event. Output: void; treats only the marker as a hint to query Java. */
    const onStorage=(event:StorageEvent):void=>{if(event.key===SESSION_CHANGE_KEY && event.newValue) void revalidate(true);};
    /** Args: none. Output: void; verifies identity after a generic role denial without replaying the request. */
    const onSessionCheck=():void=>{void revalidate(true);};
    window.addEventListener("focus",onFocus);
    document.addEventListener("visibilitychange",onVisible);
    window.addEventListener("storage",onStorage);
    window.addEventListener("studyflow:session-check",onSessionCheck);
    return ()=>{
      active=false;
      window.removeEventListener("focus",onFocus);
      document.removeEventListener("visibilitychange",onVisible);
      window.removeEventListener("storage",onStorage);
      window.removeEventListener("studyflow:session-check",onSessionCheck);
    };
  }, []);

  const login = useCallback(
    async (credentials: LoginRequest): Promise<User> => {
      changingSession.current=true;sessionRevision.current++;
      setIsLoading(true);
      setError(null);
      try {
        const loggedInUser = await authApi.login(credentials);
        setUser(loggedInUser);
        userRef.current=loggedInUser;
        signalSessionChange();
        return loggedInUser;
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Đăng nhập không thành công. Vui lòng kiểm tra lại.";
        setError(message);
        throw err;
      } finally {
        changingSession.current=false;
        setIsLoading(false);
      }
    },
    []
  );

  const register = useCallback(
    async (data: RegisterRequest): Promise<RegistrationStatusResponse> => {
      setIsLoading(true);
      setError(null);
      try {
        return await authApi.register(data);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Đăng ký không thành công. Vui lòng thử lại.";
        setError(message);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  /**
   * Args: pending email and six-digit OTP. Input: Student registration challenge.
   * Output: void after Java creates the account. Errors: API/validation errors propagate.
   */
  const verifyRegistration = useCallback(async (data: VerifyRegistrationRequest): Promise<void> => {
    setError(null);
    await authApi.verifyRegistration(data);
  }, []);

  /**
   * Args: pending registration email. Input: explicit resend after server cooldown.
   * Output: new OTP timing. Errors: API/validation errors propagate.
   */
  const resendVerification = useCallback(
    async (data: ResendVerificationRequest): Promise<RegistrationStatusResponse> => {
      setError(null);
      return await authApi.resendVerification(data);
    },
    []
  );

  const logout = useCallback(async (): Promise<void> => {
    changingSession.current=true;sessionRevision.current++;
    setIsLoading(true);
    try {
      await authApi.logout();
    } finally {
      userRef.current=null;
      setUser(null);
      setIsLoading(false);
      changingSession.current=false;
      signalSessionChange();
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const value: AuthContextType = {
    user,
    role: user?.role ?? null,
    isAuthenticated: !!user,
    isLoading,
    error,
    login,
    register,
    verifyRegistration,
    resendVerification,
    logout,
    clearError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Hook to consume AuthContext.
 * Throws an informative error if used outside AuthProvider.
 *
 * @returns {AuthContextType}
 */
export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
