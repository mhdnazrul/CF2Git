import React from "react";

export default function Footer() {
  return (
    <div className="w-full text-center py-4 bg-surface mt-auto">
      <p className="text-[10px] text-muted font-mono whitespace-nowrap">
        Having Issues?{" "}
        <a 
          href="https://github.com/mhdnazrul/CodeforcesSync/issues" 
          target="_blank" 
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          Report Bug
        </a>
        {" | "}
        Made with <span className="text-danger">❤️</span> by{" "}
        <a 
          href="https://github.com/mhdnazrul" 
          target="_blank" 
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          @mhdnazrul
        </a>
      </p>
    </div>
  );
}
