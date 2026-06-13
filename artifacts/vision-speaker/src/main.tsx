import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { getSettings, applySettingsToDOM } from "./lib/storage";

// Apply persisted theme/background synchronously before React renders (no flash)
applySettingsToDOM(getSettings());

createRoot(document.getElementById("root")!).render(<App />);
