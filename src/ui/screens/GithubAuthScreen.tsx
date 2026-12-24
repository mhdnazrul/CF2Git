import React, { useState } from "react";
import Button from "../components/Button";
import Footer from "../components/Footer";
import { useApi } from "../contexts/ApiContext";
import { safeErrorString } from "../utils/errors";
import Logo from "../../assets/cf2git-mark.png";

interface Props {
  onNext: () => void;
  onBack: () => void;
}

function friendlyOAuthError(msg: string): string {
  if (!msg) return "Authorization failed. Please try again.";
  const lower = msg.toLowerCase();
  if (lower.includes("access_denied") || lower.includes("cancel")) {
    return "Authorization was canceled.";
  }
  if (lower.includes("state mismatch") || lower.includes("csrf")) {
    return "Security check failed. Please try again.";
  }
  if (lower.includes("configured") || lower.includes("network error") || lower.includes("fetch")) {
    return "Could not reach the authentication server. Check your internet connection.";
  }
  if (lower.includes("token_exchange") || lower.includes("github")) {
    return "GitHub returned an error during authorization.";
  }
  return "An unexpected error occurred. Please try again.";
}

export default function GithubAuthScreen({ onNext, onBack }: Props) {
  const { connectGitHub } = useApi();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    setLoading(true);
    setError("");
    try {
      await connectGitHub();
      onNext();
    } catch (err: unknown) {
      setError(friendlyOAuthError(safeErrorString(err)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-background text-foreground">
      <header className="px-4 pt-3 pb-3 border-b border-border shrink-0">
        <div className="flex items-center">
          <Button variant="icon" onClick={onBack} title="Back" aria-label="Go back">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6M9 12h12" />
            </svg>
          </Button>
          <p className="flex-1 text-center text-sm font-semibold">Step 1 of 3</p>
          <span aria-hidden="true" className="w-8" />
        </div>
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={1}
          className="mt-3 flex gap-1.5"
        >
          {[0, 1, 2].map((segment) => (
            <span key={segment} className={`h-1.5 flex-1 rounded-full ${segment < 1 ? "bg-primary" : "bg-surface-muted"}`} />
          ))}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto flex flex-col items-center px-6 py-5">
        <div className="my-auto w-full max-w-xs flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-2xl border border-border bg-surface flex items-center justify-center mb-4">
            <img src={Logo} className="w-10 h-10 object-contain" alt="" />
          </div>

          <h1 className="text-xl font-bold mb-2">Connect GitHub</h1>
          <p className="text-[13px] text-muted leading-relaxed mb-5">
            Sign in with OAuth so CF2Git can commit accepted solutions to your chosen repository.
          </p>

          <Button
            variant="primary"
            size="full"
            onClick={handleLogin}
            isLoading={loading}
            leftIcon={
              !loading && (
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
              )
            }
          >
            {loading ? "Authorizing..." : "Continue with GitHub"}
          </Button>

          {error && (
            <p role="alert" className="mt-3 w-full rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-left text-[11px] text-danger">
              {error}
            </p>
          )}

          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            Your token stays in local browser storage. Revoke access anytime on GitHub.
          </p>
        </div>
      </main>

      <Footer />
    </div>
  );
}
