  import { createRoot } from "react-dom/client";
  import App from "./App.tsx";
  import DeviceSimulator from "./admin/DeviceSimulator.tsx";
  import "./index.css";
  import Gate from "./backend/Gate.tsx";
  import { backendOn } from "./backend/sync.ts";

  // /device-sim is the POC device simulator for the admin remote control (see src/admin/lib/deviceLink.ts).
  createRoot(document.getElementById("root")!).render(location.pathname === "/device-sim" ? <DeviceSimulator /> : backendOn ? <Gate /> : <App />);
