import React, { useState } from "react";
import { browserApi } from "../../platform/browser";
import Button from "../components/Button";
import Input from "../components/Input";
import Footer from "../components/Footer";
import { useApi } from "../contexts/ApiContext";
import { safeErrorString, validateCodeforcesHandle } from "../utils/errors";

interface Props {
  onNext: () => void;
  onBack: () => void;
}

export default function CodeforcesAuthScreen({ onNext, onBack }: Props) {
  const { connectCodeforces } = useApi();
  const [handle, setHandle] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detecting, setDetecting] = useState(false);

  const handleConnect = async () => {
    const validationError = validateCodeforcesHandle(handle);
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true);
    setError("");
    try {
      await connectCodeforces(handle);
      onNext();
    } catch (err: unknown) {
      setError(safeErrorString(err) || "User not found");
    } finally {
      setLoading(false);
    }
  };

  const handleDetect = async () => {
    setDetecting(true);
    setError("");
    try {
      const tabs = await browserApi.tabs.query({ url: "*://codeforces.com/*" });
      if (!tabs.length) {
        throw new Error("Open codeforces.com in any tab first");
      }
      const tab = tabs.find((t) => t.active) || tabs[0];
      if (tab.id == null) throw new Error("No tab ID");

      const url = tab.url || "";
      const profileMatch = url.match(/codeforces\.com\/profile\/([^/?#]+)/);
      if (profileMatch) {
        setHandle(decodeURIComponent(profileMatch[1]));
        return;
      }

      const results = await browserApi.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const el = document.querySelector('a[href^="/profile/"]') as HTMLElement | null;
          if (el?.innerText?.trim()) return el.innerText.trim();
          const sidebar = document.querySelector('.personal-sidebar .handle') as HTMLElement | null;
          if (sidebar?.innerText?.trim()) return sidebar.innerText.trim();
          return null;
        },
      });

      const detected = results?.[0]?.result;
      if (detected) {
        setHandle(detected);
      } else {
        throw new Error("Could not detect handle from page");
      }
    } catch (err: unknown) {
      setError(safeErrorString(err));
    } finally {
      setDetecting(false);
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
          <p className="flex-1 text-center text-sm font-semibold">Step 2 of 3</p>
          <span aria-hidden="true" className="w-8" />
        </div>
        <div
          role="progressbar"
          aria-label="Setup progress"
          aria-valuemin={1}
          aria-valuemax={3}
          aria-valuenow={2}
          className="mt-3 flex gap-1.5"
        >
          {[0, 1, 2].map((segment) => (
            <span key={segment} className={`h-1.5 flex-1 rounded-full ${segment < 2 ? "bg-primary" : "bg-surface-muted"}`} />
          ))}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-5 py-5">
        <div className="w-full max-w-xs mx-auto">
          <h1 className="text-lg font-bold mb-2">Link Codeforces Handle</h1>
          <p className="text-[13px] text-muted leading-relaxed mb-5">
            Enter your public handle or detect it from an open Codeforces tab.
          </p>

          <div className="mb-3">
            <Input
              label="Codeforces Handle"
              placeholder="Enter your Codeforces handle"
              value={handle}
              onChange={(e) => { setHandle(e.target.value); setError(""); }}
              error={error}
            />
            {handle && !error && !validateCodeforcesHandle(handle) && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-success">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 12l4 4L19 6" />
                </svg>
                Handle ready
              </p>
            )}
          </div>

          <div className="flex justify-between gap-3">
            <Button
              variant="ghost"
              size="half"
              className="border border-border"
              onClick={handleDetect}
              isLoading={detecting}
            >
              {detecting ? "Detecting..." : "Auto Detect"}
            </Button>
            <Button variant="primary" size="half" onClick={handleConnect} isLoading={loading}>
              {loading ? "Connecting..." : "Continue"}
            </Button>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
