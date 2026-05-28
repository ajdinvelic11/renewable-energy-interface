import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from "react";

import { getAuthStatus, logout as logoutRequest, verifyCredential as verifyCredentialRequest } from "../api/auth";
import type { AuthStatusResponse, CredentialSummary } from "../types/auth";

interface AuthContextValue {
  authenticated: boolean;
  credentialSummary: CredentialSummary | null;
  loading: boolean;
  verifyCredential: (vcJwt: string) => Promise<AuthStatusResponse>;
  logout: () => Promise<void>;
  refreshStatus: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [authenticated, setAuthenticated] = useState(false);
  const [credentialSummary, setCredentialSummary] = useState<CredentialSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const applyAuthStatus = (status: AuthStatusResponse) => {
    setAuthenticated(status.authenticated);
    setCredentialSummary(status.authenticated ? status.credential_summary ?? null : null);
  };

  const refreshStatus = async () => {
    setLoading(true);
    try {
      const status = await getAuthStatus();
      applyAuthStatus(status);
    } catch {
      setAuthenticated(false);
      setCredentialSummary(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshStatus();
  }, []);

  const verifyCredential = async (vcJwt: string) => {
    const status = await verifyCredentialRequest(vcJwt);
    applyAuthStatus(status);
    return status;
  };

  const logout = async () => {
    try {
      await logoutRequest();
    } finally {
      setAuthenticated(false);
      setCredentialSummary(null);
    }
  };

  const value = useMemo(
    () => ({
      authenticated,
      credentialSummary,
      loading,
      verifyCredential,
      logout,
      refreshStatus,
    }),
    [authenticated, credentialSummary, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
