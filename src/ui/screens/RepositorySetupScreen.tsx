import { useState, useRef, useCallback, useEffect } from "react";
import { browserApi } from "../../platform/browser";
import Button from "../components/Button";
import Input from "../components/Input";
import Footer from "../components/Footer";
import { useApi } from "../contexts/ApiContext";
import { safeErrorString, validateGithubRepo } from "../utils/errors";
import { isSafeSubdirectory } from "../../shared/utils/formatters";

function parseOwnerRepo(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/#.?]+)/);
  if (urlMatch) return { owner: urlMatch[1], repo: urlMatch[2] };
  const repoMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (repoMatch) return { owner: repoMatch[1], repo: repoMatch[2] };
  return null;
}

interface Props {
  onNext: () => void;
  onBack: () => void;
}

export default function RepositorySetupScreen({ onNext, onBack }: Props) {
  const { linkRepository } = useApi();
  const [url, setUrl] = useState("");
  const [subdir, setSubdir] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [urlError, setUrlError] = useState("");
  const [validating, setValidating] = useState(false);
  const [validated, setValidated] = useState<"valid" | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const validationRequestRef = useRef(0);

  useEffect(
    () => () => {
      validationRequestRef.current += 1;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  const handleUrlChange = useCallback((value: string) => {
    const validationRequest = ++validationRequestRef.current;
    setUrl(value);
    setUrlError("");
    setValidated(null);
    setValidating(false);
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = value.trim();
    if (!trimmed) return;

    const formatError = validateGithubRepo(trimmed);
    if (formatError) {
      setUrlError(formatError);
      return;
    }

    const parsed = parseOwnerRepo(trimmed);
    if (!parsed) {
      setUrlError("Enter a valid GitHub URL or owner/repo name");
      return;
    }

    debounceRef.current = setTimeout(async () => {
      debounceRef.current = undefined;
      if (validationRequest !== validationRequestRef.current) return;
      setValidating(true);
      try {
        const response = await browserApi.runtime.sendMessage({
          type: "VALIDATE_REPO",
          repo: `${parsed.owner}/${parsed.repo}`,
        });
        if (validationRequest !== validationRequestRef.current) return;
        if (response?.valid) {
          setValidated("valid");
        } else {
          setUrlError(response?.error || "Repository validation failed");
        }
      } catch {
        if (validationRequest === validationRequestRef.current) {
          setUrlError("Failed to validate repository");
        }
      } finally {
        if (validationRequest === validationRequestRef.current) {
          setValidating(false);
        }
      }
    }, 500);
  }, []);

  const handleFinish = async () => {
    if (validated !== "valid") return;
    if (!isSafeSubdirectory(subdir)) {
      setError("Subdirectory cannot contain '.' or '..' path segments or backslashes.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await linkRepository(url, subdir);
      onNext();
    } catch (err: unknown) {
      setError(safeErrorString(err) || "Failed to link repository");
    } finally {
      setLoading(false);
    }
  };

  const canProceed = validated === "valid" && !loading;
  const parsedRepository = parseOwnerRepo(url);
  const previewPath = parsedRepository
    ? [ `${parsedRepository.owner}/${parsedRepository.repo}`, subdir.trim() ].filter(Boolean).join("/")
    : "";

  return (
    <div className="flex flex-col h-full overflow-hidden bg-background text-foreground">
      <header className="px-4 pt-3 pb-3 border-b border-border shrink-0">
        <div className="flex items-center">
          <Button variant="icon" onClick={onBack} title="Back" aria-label="Go back">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6M9 12h12" />
            </svg>
          </Button>
          <p className="flex-1 text-center text-sm font-semibold">Step 3 of 3</p>
          <span aria-hidden="true" className="w-8" />
        </div>
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={3}
          className="mt-3 flex gap-1.5"
        >
          {[0, 1, 2].map((segment) => (
            <span key={segment} className="h-1.5 flex-1 rounded-full bg-primary" />
          ))}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-5 py-4">
        <div className="w-full max-w-xs mx-auto">
          <h1 className="text-lg font-bold mb-1">Choose Repository</h1>
          <p className="text-[12px] text-muted leading-relaxed mb-4">
            One last step. Choose where accepted solutions should be pushed.
          </p>

          <div className="space-y-3">
            <Input
              label="GitHub Repository"
              placeholder="owner/repository"
              value={url}
              onChange={(e) => handleUrlChange(e.target.value)}
              error={urlError}
            />
            {validating && (
              <div role="status" className="flex items-center gap-2 text-[11px] text-muted">
                <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Checking repository...
              </div>
            )}
            {validated === "valid" && (
              <p role="status" className="flex items-center gap-1.5 text-[11px] text-success">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 12l4 4L19 6" />
                </svg>
                Repository verified
              </p>
            )}
            <Input
              label="Subdirectory (optional)"
              placeholder="solutions/codeforces"
              value={subdir}
              error={!isSafeSubdirectory(subdir) ? "Use folder names without '.' or '..' segments or backslashes." : undefined}
              onChange={(e) => { setSubdir(e.target.value); setError(""); }}
            />
          </div>

          {validated === "valid" && previewPath && (
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-surface-muted px-3 py-2 text-[11px] text-muted">
              <svg className="mt-0.5 h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h6l2 2h10v10H3z" />
              </svg>
              <span className="break-all">{previewPath}</span>
            </div>
          )}

          {error && <p role="alert" className="mt-3 text-[11px] text-danger">{error}</p>}

          <p className="mt-3 text-center text-[11px] text-muted">
            You can change this later.
          </p>

          <Button variant="primary" size="full" className="mt-3" onClick={handleFinish} isLoading={loading} disabled={!canProceed}>
            Finish Setup
          </Button>
        </div>
      </main>

      <Footer />
    </div>
  );
}
