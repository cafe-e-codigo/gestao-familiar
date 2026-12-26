import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { loadFonts } from "./app/fonts";
import "./index.css";

/* SPEC-UI §13 — dispara o download das .woff2 já no boot. */
loadFonts();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
