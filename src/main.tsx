import { createRoot } from "react-dom/client";
import "./model/registry";
import "./props/index";
import { App } from "./App";
import { useApp } from "./state/store";

// For testing/automatisering i dev: window.__app.getState()
if (import.meta.env.DEV) (window as unknown as { __app: typeof useApp }).__app = useApp;
import "./styles.css";

createRoot(document.getElementById("root")!).render(<App />);
