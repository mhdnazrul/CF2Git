import React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export default function Input({ label, error, className = "", ...props }: InputProps) {
  return (
    <div className={`flex flex-col gap-1.5 w-full ${className}`}>
      {label && (
        <label className="text-sm font-semibold text-foreground">
          {label}
        </label>
      )}
      <input
        className={`w-full px-3 py-2.5 rounded-lg border bg-surface text-foreground outline-none transition-all duration-150 text-sm font-mono
          ${error 
            ? "border-danger focus:border-danger focus:ring-2 focus:ring-danger/20"
            : "border-border focus:border-primary focus:ring-2 focus:ring-primary/20"
          }
          placeholder:text-muted
        `}
        {...props}
      />
      {error && <span className="text-[11px] text-danger font-medium">{error}</span>}
    </div>
  );
}
