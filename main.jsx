import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { initTilt } from "./lib/tilt3d";
import "react-toastify/dist/ReactToastify.css";
import "./index.css";
import "./styles/command-center.css";
import "./styles/theme.css";

initTilt();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
        <ToastContainer position="top-right" autoClose={2500} theme="dark" />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
