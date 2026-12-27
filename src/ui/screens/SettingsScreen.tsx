import { useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Card from "../components/Card";
import Button from "../components/Button";
import Input from "../components/Input";
import { useApi } from "../contexts/ApiContext";
import { safeErrorString, validateGithubRepo, extractRepoName } from "../utils/errors";
import { isSafeSubdirectory } from "../../shared/utils/formatters";

export default function SettingsScreen({ onTabChange }: { onTabChange: (tab: "dashboard" | "settings" | "welcome") => void }) {
  const { settings, saveSettings, resetAll } = useApi();
  const [repoUrl, setRepoUrl] = useState(settings?.githubRepo || "");
  const [subdir, setSubdir] = useState(settings?.subdirectoryName || "");
  const [loading, setLoading] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"" | "saved" | "error">("");
  const [urlError, setUrlError] = useState("");
  const [subdirError, setSubdirError] = useState("");
  const [showComingSoon, setShowComingSoon] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState("");

  const handleSave = async () => {
    setSaveStatus("");
    const validationError = validateGithubRepo(repoUrl);
    if (validationError) {
      setUrlError(validationError);
      return;
    }
    if (!isSafeSubdirectory(subdir)) {
      setSubdirError("Subdirectory cannot contain '.' or '..' path segments or backslashes.");
      return;
    }
    setSubdirError("");
    setLoading(true);
    try {
      await saveSettings({ githubRepo: extractRepoName(repoUrl), subdirectoryName: subdir, useSubdirectory: !!subdir });
      setSaveStatus("saved");
    } catch (err: unknown) {
      setSaveStatus("error");
      setUrlError(safeErrorString(err));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setResetError("");
    try {
      await resetAll();
      setShowResetConfirm(false);
      onTabChange("welcome");
    } catch (err: unknown) {
      setResetError(safeErrorString(err));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-background text-foreground">
      <Header activeTab="settings" onTabChange={onTabChange} ghRepoPath={settings?.githubRepo?.includes("/") ? settings.githubRepo : (settings?.githubUsername && settings?.githubRepo ? `${settings.githubUsername}/${settings.githubRepo}` : undefined)} cfHandle={settings?.codeforcesHandle} />

      <main className="flex-1 min-h-0 overflow-y-auto scrollbar-none space-y-3 px-3 py-3">
        <div className="flex items-center justify-between px-1">
          <h1 className="text-lg font-bold">Settings</h1>
          <button
            type="button"
            onClick={() => onTabChange("dashboard")}
            className="rounded-full p-1.5 text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            title="Close settings"
            aria-label="Close settings"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <Card title="Connections">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-foreground">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                </svg>
              </div>
              <div className="min-w-0 flex-1 font-mono text-[11px]">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="font-bold">GitHub</p>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${settings?.githubToken ? "bg-success/10 text-success" : "bg-surface-muted text-muted"}`}>
                    {settings?.githubToken ? "Connected" : "Not connected"}
                  </span>
                </div>
                <p className="break-all text-muted">Username: {settings?.githubUsername || "Not connected"}</p>
                <p className="break-all text-muted">Repository: {settings?.githubRepo || "Not linked"}</p>
              </div>
            </div>

            <hr className="border-border" />

            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-foreground">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4.5 10.5v6M9 7.5v9M13.5 4.5v12M18 9v7.5" />
                </svg>
              </div>
              <div className="min-w-0 flex-1 font-mono text-[11px]">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="font-bold">Codeforces</p>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${settings?.codeforcesHandle ? "bg-success/10 text-success" : "bg-surface-muted text-muted"}`}>
                    {settings?.codeforcesHandle ? "Connected" : "Not connected"}
                  </span>
                </div>
                <p className="break-all text-muted">Handle: {settings?.codeforcesHandle || "Not connected"}</p>
              </div>
            </div>
          </div>
        </Card>

        <Card title="Sync Target">
          <div className="space-y-3">
            <Input
              label="GitHub Repository"
              value={repoUrl}
              onChange={(e) => { setRepoUrl(e.target.value); setUrlError(""); }}
              placeholder="owner/repository"
              error={urlError}
            />
            <Input
              label="Subdirectory (optional)"
              value={subdir}
              onChange={(e) => { setSubdir(e.target.value); setSubdirError(""); }}
              placeholder="solutions/codeforces"
              error={!isSafeSubdirectory(subdir) ? "Use folder names without '.' or '..' segments or backslashes." : subdirError}
            />

            <button
              type="button"
              onClick={() => setShowComingSoon(true)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2.5 text-left text-[12px] text-foreground transition-colors hover:bg-border"
            >
              <span>All Submissions Sync</span>
              <span className="rounded-full bg-surface px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-muted">Coming Soon</span>
            </button>

            {saveStatus === "saved" && (
              <p role="status" className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[11px] text-success">
                Settings saved successfully.
              </p>
            )}
            {saveStatus === "error" && (
              <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-[11px] text-danger">
                Settings could not be saved. Please try again.
              </p>
            )}

            <Button
              variant="primary"
              size="full"
              onClick={handleSave}
              isLoading={loading}
              leftIcon={
                !loading && (
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                )
              }
            >
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </Card>

        <Card title={<span className="text-danger">Danger Zone</span>}>
          <p className="mb-3 text-[11px] leading-relaxed text-muted">
            Reset extension data and sign out of connected accounts.
          </p>
          <Button
            variant="danger"
            size="full"
            onClick={() => { setResetError(""); setShowResetConfirm(true); }}
            leftIcon={
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            }
          >
            Reset Extension Data
          </Button>
        </Card>
      </main>

      <Footer />

      {showComingSoon && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-5">
          <div role="dialog" aria-modal="true" aria-labelledby="coming-soon-title" className="w-full max-w-[280px] rounded-xl border border-border bg-surface p-5 shadow-xl">
            <h2 id="coming-soon-title" className="mb-2 text-center font-semibold text-foreground">All Submissions Sync</h2>
            <p className="text-center text-[12px] leading-relaxed text-muted">
              This feature will sync all historical accepted submissions from Codeforces.
            </p>
            <Button variant="primary" size="full" className="mt-4" onClick={() => setShowComingSoon(false)}>
              Got it
            </Button>
          </div>
        </div>
      )}

      {showResetConfirm && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-5">
          <div role="dialog" aria-modal="true" aria-labelledby="reset-confirm-title" className="w-full max-w-[280px] rounded-xl border border-border bg-surface p-5 shadow-xl">
            <h2 id="reset-confirm-title" className="mb-2 text-center font-semibold text-danger">Reset extension data?</h2>
            <p className="text-center text-[12px] leading-relaxed text-muted">
              This will clear your saved settings and sign you out. This action cannot be undone.
            </p>
            {resetError && (
              <p role="alert" className="mt-3 text-center text-[11px] text-danger">
                {resetError}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <Button
                variant="ghost"
                size="half"
                className="border border-border"
                onClick={() => { setResetError(""); setShowResetConfirm(false); }}
                disabled={resetting}
              >
                Cancel
              </Button>
              <Button variant="danger" size="half" onClick={handleReset} isLoading={resetting}>
                {resetting ? "Resetting..." : "Reset All"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
