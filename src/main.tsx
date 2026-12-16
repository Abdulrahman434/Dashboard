  import { createRoot } from "react-dom/client";
  import { lazy, Suspense } from "react";
  import DeviceSimulator from "./admin/DeviceSimulator.tsx";
  import "./index.css";
  import Gate from "./backend/Gate.tsx";
  import { backendOn } from "./backend/sync.ts";

  // Loaded on demand: with the backend on, the app's stores must not read (or publish) anything before sign-in (Gate).
  const App = lazy(() => import("./App.tsx"));

  // /device-sim is the POC device simulator for the admin remote control (see src/admin/lib/deviceLink.ts).
  createRoot(document.getElementById("root")!).render(location.pathname === "/device-sim" ? <DeviceSimulator /> : backendOn ? <Gate /> : <Suspense fallback={null}><App /></Suspense>);
