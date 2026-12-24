import React from "react";
import AppUI from "./ui/App";
import { ApiProvider } from "./ui/contexts/ApiContext";
import { ThemeProvider } from "./ui/theme";
import "./index.css";

export default function App() {
  return (
    <ThemeProvider>
      <ApiProvider>
        <AppUI />
      </ApiProvider>
    </ThemeProvider>
  );
}
