"use client";

import { useCallback, useEffect } from "react";
import { MobileNavigation, Sidebar } from "~/components/layout/sidebar";
import AuthGuard from "~/components/auth/auth-guard";
import { ToastContainer } from "~/components/ui/toast";
import { ConfirmDialog } from "~/components/ui/confirm-dialog";
import { useSidebarStore } from "~/store/useSidebarStore";
import { useAuthStore } from "~/store/useAuthStore";
import { applyRemoteFinanceChange, useFinanceStore } from "~/store/useFinanceStore";
import { useAppConfigStore } from "~/store/useAppConfigStore";
import { applyBrand } from "~/lib/brand";
import { subscribeFinanceEvents } from "~/lib/subscribe-finance-events";
import { MotionConfig } from "framer-motion";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const collapsed = useSidebarStore((s) => s.collapsed);
  const token = useAuthStore((state) => state.token);
  const refreshAll = useFinanceStore((state) => state.refreshAll);
  const dataToken = useFinanceStore((state) => state.dataToken);
  const syncError = useFinanceStore((state) => state.syncError);
  // Read once at render — `useAppConfigStore` already persists the
  // config to localStorage, so a refresh preserves the footer text
  // without needing a server round-trip on every navigation.
  const footerText = useAppConfigStore((s) => s.config.footerText);
  const brandPrimary = useAppConfigStore((s) => s.config.primaryColor);
  const brandAccent = useAppConfigStore((s) => s.config.accentColor);

  useEffect(() => {
    applyBrand(brandPrimary, brandAccent);
  }, [brandPrimary, brandAccent]);

  const fetchData = useCallback((invalidateLists = false) => {
    if (!token || token === "dev-fallback-token") return;
    void refreshAll({ silent: true, invalidateLists });
  }, [token, refreshAll]);

  useEffect(() => {
    if (!token || token === "dev-fallback-token") return;
    let loaded = false;
    const fallback = window.setTimeout(() => {
      loaded = true;
      fetchData();
    }, 800);
    const unsubscribe = subscribeFinanceEvents(
      token,
      () => {
        window.clearTimeout(fallback);
        fetchData(loaded);
        loaded = true;
      },
      (resource, method) => applyRemoteFinanceChange(token, resource, method),
    );
    return () => {
      window.clearTimeout(fallback);
      unsubscribe();
    };
  }, [fetchData, token]);

  useEffect(() => {
    const retryFailedBootstrap = () => {
      if (useFinanceStore.getState().syncError) fetchData(true);
    };
    window.addEventListener("online", retryFailedBootstrap);
    return () => window.removeEventListener("online", retryFailedBootstrap);
  }, [fetchData]);

  return (
    <MotionConfig reducedMotion="user">
      <AuthGuard>
        <div className="bg-bg-base flex h-[100dvh] flex-col overflow-hidden">
          {/* Ambient veil behind the app: the glass surfaces refract this. */}
          <div aria-hidden className="backdrop-scene" />
          <Sidebar />
          {/* The scroll container is <main>, not the document: a sticky header
              only sticks inside the element that actually scrolls. With an
              auto-height main the page scrolled on <body> and the header
              travelled with it. */}
          <main
            className={`min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain motion-safe:transition-[margin-left] motion-safe:duration-300 ${collapsed ? "md:ml-[76px]" : "md:ml-[244px]"}`}
          >
            <div className="flex min-h-full flex-col">
              {syncError && (
                <div
                  role="status"
                  className="bg-surface-card text-text-secondary shadow-card mx-4 mt-4 flex flex-wrap items-center gap-3 rounded-lg p-3 text-sm"
                >
                  <p className="flex-1">
                    {syncError} Data yang sudah dimuat tetap ditampilkan.
                  </p>
                  <button
                    type="button"
                    onClick={() => fetchData(true)}
                    className="text-text-primary border-border focus-visible:ring-primary rounded-lg border px-3 py-2 focus-visible:ring-2 focus-visible:outline-none"
                  >
                    Coba sinkronkan
                  </button>
                </div>
              )}
              {dataToken !== token &&
              token &&
              token !== "dev-fallback-token" ? (
                <div role="status" className="text-text-secondary p-6 text-sm">
                  {syncError
                    ? "Data belum berhasil dimuat. Coba sinkronkan kembali."
                    : "Memuat data keuangan..."}
                </div>
              ) : (
                children
              )}
              {footerText && (
                <footer className="text-text-muted border-border/60 mt-10 border-t pt-4 pb-6 text-center text-[11px]">
                  {footerText}
                </footer>
              )}
            </div>
          </main>
          <MobileNavigation />
        </div>
        <ToastContainer />
        <ConfirmDialog />
      </AuthGuard>
    </MotionConfig>
  );
}
