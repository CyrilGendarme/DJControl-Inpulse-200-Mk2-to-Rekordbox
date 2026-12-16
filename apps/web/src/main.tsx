import "@mantine/core/styles.layer.css";
import "@mantine/notifications/styles.layer.css";
import "@popuri/kit/web/fonts.css";
import "./app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
