import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import { NotificationProvider } from "./context/NotificationContext.jsx";
import ToastContainer from "./components/ToastContainer.jsx";
import QueueMonitor from "./components/QueueMonitor.jsx";
import "./index.css";
import App from "./App.jsx";

const setProjectFavicon = () => {
  const faviconHref = "/hospital-tab-logo.png?v=1";
  const existingIcons = document.querySelectorAll("link[rel='icon'], link[rel='shortcut icon']");
  existingIcons.forEach((iconLink) => iconLink.remove());

  const icon = document.createElement("link");
  icon.rel = "icon";
  icon.type = "image/png";
  icon.href = faviconHref;
  document.head.appendChild(icon);

  const shortcutIcon = document.createElement("link");
  shortcutIcon.rel = "shortcut icon";
  shortcutIcon.type = "image/png";
  shortcutIcon.href = faviconHref;
  document.head.appendChild(shortcutIcon);
};

const clearDevServiceWorkers = async () => {
  if (!import.meta.env.DEV || !("serviceWorker" in navigator)) {
    return;
  }

  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map((registration) => registration.unregister()));

  if ("caches" in window) {
    const cacheKeys = await caches.keys();
    await Promise.all(cacheKeys.map((cacheKey) => caches.delete(cacheKey)));
  }
};

setProjectFavicon();
clearDevServiceWorkers();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <ToastContainer />
          <QueueMonitor />
          <App />
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
);
