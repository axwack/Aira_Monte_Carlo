import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import { installNumberPaste } from "./parseNumericEntry";
import { initTheme } from "./themeInit";

installNumberPaste();
initTheme();

const rootElement = document.getElementById("root");
const root = createRoot(rootElement);

root.render(
  <StrictMode>
    <App />
  </StrictMode>
);
