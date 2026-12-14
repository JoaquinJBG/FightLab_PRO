import { TabBar } from "@/components/tab-bar";
import { OnboardingGate } from "@/components/onboarding-gate";
import { ServerWarmup } from "@/components/server-warmup";
import { StateRejectedNotice } from "@/components/state-rejected-notice";
import { OfflineNotice } from "@/components/offline-notice";
import { WeighMigrate } from "@/components/weigh-migrate";
import { ShellPrefetch } from "@/components/shell-prefetch";

export default function ShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <ServerWarmup />
      <StateRejectedNotice />
      <OfflineNotice />
      {/* `pb-tabbar`: lo último de cada pantalla (el campo del chat, «Registrar medición»…) queda
          siempre por encima de la barra de pestañas, que flota fija abajo (globals.css). */}
      <main className="safe-top pb-tabbar flex-1 px-4">
        <OnboardingGate>{children}</OnboardingGate>
      </main>
      <WeighMigrate />
      <ShellPrefetch />
      <TabBar />
    </div>
  );
}
