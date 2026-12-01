import { createRoot } from "react-dom/client";
import "./styles.css";
import App from "./App";
import { CoreProvider } from "./core";

createRoot(document.getElementById("root")!).render(<CoreProvider><App /></CoreProvider>);
