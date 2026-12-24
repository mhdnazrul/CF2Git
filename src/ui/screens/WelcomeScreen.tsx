import React from "react";
import Button from "../components/Button";
import Footer from "../components/Footer";
import Logo from "../../assets/cf2git-mark.png";

export default function WelcomeScreen({ onNext }: { onNext: () => void }) {
  return (
    <div className="flex flex-col h-full bg-background text-foreground">
      <header className="h-14 px-4 flex items-center gap-2 border-b border-border shrink-0">
        <img src={Logo} className="w-7 h-7 object-contain" alt="" />
        <span className="font-bold text-sm tracking-tight">CF2Git</span>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 py-5 text-center">
        <div className="w-full max-w-xs flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl border border-border bg-surface flex items-center justify-center mb-4">
            <img src={Logo} className="w-11 h-11 object-contain" alt="" />
          </div>

          <h1 className="text-xl font-bold mb-2">Welcome to CF2Git</h1>
          <p className="text-[13px] text-muted leading-relaxed mb-5">
            Automatically push accepted Codeforces solutions to GitHub in the background.
          </p>

          <div className="w-full flex items-center justify-center gap-2 rounded-lg border border-border bg-surface-muted px-3 py-2 text-xs text-muted mb-5">
            <span>GitHub</span>
            <span aria-hidden="true">→</span>
            <span>Handle</span>
            <span aria-hidden="true">→</span>
            <span>Repository</span>
          </div>

          <div className="w-full space-y-2">
            <Button variant="primary" size="full" onClick={onNext}>
              Start Setup
            </Button>
            <p className="text-center text-[11px] text-muted">
              Takes under 2 minutes.
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
