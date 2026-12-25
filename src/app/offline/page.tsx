import { CloudOff } from "lucide-react";
import { ar } from "@/lib/i18n";
import { OfflineRecorder } from "./recorder";

export default function OfflinePage() {
  return (
    <main className="desk narrow">
      <header>
        <CloudOff aria-hidden size={32} />
        <h1>{ar.pwa.shortName}</h1>
      </header>
      <OfflineRecorder />
    </main>
  );
}
