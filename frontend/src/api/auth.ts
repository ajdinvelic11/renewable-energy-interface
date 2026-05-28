import { request } from "./client";
import type { AuthStatusResponse, LogoutResponse, VerifyCredentialRequest } from "../types/auth";

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  return request<AuthStatusResponse>("/api/auth/status");
}

export async function verifyCredential(vcJwt: string): Promise<AuthStatusResponse> {
  const payload: VerifyCredentialRequest = { vc_jwt: vcJwt };
  return request<AuthStatusResponse>("/api/auth/verify-credential", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function logout(): Promise<LogoutResponse> {
  return request<LogoutResponse>("/api/auth/logout", {
    method: "POST",
  });
}
