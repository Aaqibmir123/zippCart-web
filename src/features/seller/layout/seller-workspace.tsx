"use client";
import { useState, type PropsWithChildren } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { SessionBoundary } from "../../auth/session-boundary";
import { useAuth } from "../../auth/auth-provider";
import { SellerAccess, useSellerSession } from "../session/seller-access";
import { storeApi, storeQueryKey } from "../store/store-api";
import { SellerSidebar } from "./seller-sidebar";
import styles from "./seller-workspace.module.css";

function SellerShell({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const application = usePathname().startsWith("/seller/application");
  const session = useSellerSession();
  // Share the existing query keys with onboarding; no separate identity source.
  const registration = useQuery({
    queryKey: storeQueryKey(user?.id),
    queryFn: storeApi.get,
    enabled: application,
  });
  const invitation = useQuery({
    queryKey: ["seller-invitation", user?.id],
    queryFn: storeApi.invitation,
    enabled:
      application &&
      registration.isSuccess &&
      !registration.data.store &&
      user?.authMethod === "password",
    gcTime: 0,
    retry: false,
  });
  const store = application ? registration.data?.store : session.data?.store;
  const invited = application ? invitation.data?.invitation : null;
  return (
    <div className={styles.workspace} data-collapsed={collapsed}>
      <SellerSidebar
        application={application}
        storeName={store?.storeName ?? invited?.storeName}
        category={store?.storeCategory ?? invited?.storeCategory}
        collapsed={collapsed}
        onCollapse={() => setCollapsed((value) => !value)}
      />
      <main id="seller-content" className={styles.main}>
        <div className={styles.content}>
          <SellerAccess>{children}</SellerAccess>
        </div>
      </main>
    </div>
  );
}

export function SellerWorkspace({ children }: PropsWithChildren) {
  return (
    <SessionBoundary role="seller">
      <SellerShell>{children}</SellerShell>
    </SessionBoundary>
  );
}
