import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// Global Styles
import "bootstrap/dist/css/bootstrap.min.css";
import "./styles/variables.css";
import "./styles/common.css";
import "./index.css";

import App from "./App.jsx";
import "./styles/refinements.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
