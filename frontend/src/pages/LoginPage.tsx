import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, CloudSun, FileText, Loader2, ShieldCheck, Upload } from "lucide-react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";

import { ApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { CredentialSummary } from "../types/auth";

const JWT_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function formatVerifiedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

export default function LoginPage() {
  const { authenticated, loading, verifyCredential } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [vcJwt, setVcJwt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successSummary, setSuccessSummary] = useState<CredentialSummary | null>(null);
  const [verifying, setVerifying] = useState(false);

  const redirectTo = useMemo(() => {
    const state = location.state as { from?: { pathname?: string } } | null;
    return state?.from?.pathname || "/";
  }, [location.state]);

  useEffect(() => {
    if (!loading && authenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [authenticated, loading, navigate, redirectTo]);

  if (!loading && authenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  const validateCredential = () => {
    const trimmed = vcJwt.trim();
    if (!trimmed) {
      return "Credential must not be empty.";
    }
    if (!JWT_RE.test(trimmed)) {
      return "Credential must look like a VC-JWT with three dot-separated parts.";
    }
    return null;
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setSuccessSummary(null);
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    const extensionOk = /\.(jwt|txt)$/i.test(file.name);
    const typeOk =
      !file.type || file.type.startsWith("text/") || file.type === "application/jwt" || file.type === "application/octet-stream";

    if (!extensionOk && !typeOk) {
      setError("File must be a text-based .jwt or .txt credential file.");
      return;
    }

    const content = await file.text();
    if (content.length > 1_000_000) {
      setError("Credential file is too large.");
      return;
    }
    setVcJwt(content.trim());
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSuccessSummary(null);

    const validationError = validateCredential();
    if (validationError) {
      setError(validationError);
      return;
    }

    setVerifying(true);
    try {
      const response = await verifyCredential(vcJwt.trim());
      setVcJwt("");
      setSuccessSummary(response.credential_summary ?? null);
      window.setTimeout(() => {
        navigate(redirectTo, { replace: true });
      }, 900);
    } catch (err) {
      if (err instanceof ApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError("Credential verification failed.");
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50">
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-6 py-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-slate-900 text-emerald-300">
            <CloudSun className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <span className="block text-sm font-semibold text-slate-950">Renewable AI</span>
            <span className="block text-xs font-medium text-slate-500">Credential-gated platform access</span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-10 px-6 py-12 lg:grid-cols-[0.9fr_1.1fr] lg:py-20">
        <section className="flex flex-col justify-center">
          <div className="inline-flex w-fit rounded-md border border-emerald-200 bg-white px-3 py-1 text-sm font-semibold text-emerald-700 shadow-sm">
            Decentralized Access Control
          </div>
          <h1 className="mt-7 text-4xl font-semibold text-slate-950 lg:text-5xl">Decentralized Compliance Login</h1>
          <p className="mt-5 text-xl leading-8 text-slate-700">
            Verify your Gaia-X compatible Verifiable Credential to access the Renewable Asset Configuration Platform.
          </p>
          <p className="mt-5 max-w-2xl text-base leading-7 text-slate-600">
            Der Zugriff auf die Plattform erfolgt nicht über klassisches Benutzername-/Passwort-Login, sondern über ein
            dezentrales Verifiable Credential. Das Credential wird serverseitig über eine Compliance Verification API geprüft.
          </p>

          <div className="mt-8 grid gap-4">
            {[
              "No password-based access",
              "Credential-based trust",
              "Compliance verification before platform access",
            ].map((item) => (
              <div key={item} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                <ShieldCheck className="h-5 w-5 flex-none text-emerald-700" aria-hidden="true" />
                <span className="text-sm font-semibold text-slate-800">{item}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-soft lg:p-8">
          <div className="mb-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-emerald-50 text-emerald-700">
              <FileText className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-2xl font-semibold text-slate-950">Credential Verification</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Paste a VC-JWT or load a text-based credential file. The raw credential is never stored by this application.
            </p>
          </div>

          {successSummary ? (
            <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 p-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                Credential verified successfully.
              </div>
              <dl className="mt-4 grid gap-3 text-sm">
                <div>
                  <dt className="text-slate-500">Issuer</dt>
                  <dd className="mt-1 break-all font-semibold text-slate-950">{successSummary.issuer}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Subject</dt>
                  <dd className="mt-1 break-all font-semibold text-slate-950">{successSummary.subject}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Credential Type</dt>
                  <dd className="mt-1 font-semibold text-slate-950">{successSummary.credential_type}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Verified at</dt>
                  <dd className="mt-1 font-semibold text-slate-950">{formatVerifiedAt(successSummary.verified_at)}</dd>
                </div>
              </dl>
            </div>
          ) : null}

          {error ? (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <label>
              <span className="field-label">VC-JWT Credential *</span>
              <textarea
                className="field-input min-h-52 resize-y font-mono text-xs leading-5"
                value={vcJwt}
                spellCheck={false}
                onChange={(event) => {
                  setVcJwt(event.target.value);
                  setError(null);
                  setSuccessSummary(null);
                }}
                placeholder="Paste VC-JWT credential here"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 transition hover:border-emerald-400 hover:bg-emerald-50">
              <span className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-white text-slate-700 shadow-sm">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-800">Load .jwt or .txt file</span>
                  <span className="block text-xs text-slate-500">The file content is copied into the textarea.</span>
                </span>
              </span>
              <input className="sr-only" type="file" accept=".jwt,.txt,text/plain,application/jwt" onChange={handleFileChange} />
            </label>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
              Your credential is only sent to the backend for verification and is not stored as raw JWT.
            </div>

            <button
              type="submit"
              disabled={verifying}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {verifying ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              Verify Credential
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
