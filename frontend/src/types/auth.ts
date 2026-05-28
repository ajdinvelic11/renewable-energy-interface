export interface CredentialSummary {
  issuer: string;
  subject: string;
  credential_type: string;
  verified_at: string;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  credential_summary?: CredentialSummary | null;
}

export interface VerifyCredentialRequest {
  vc_jwt: string;
}

export interface LogoutResponse {
  authenticated: false;
}
