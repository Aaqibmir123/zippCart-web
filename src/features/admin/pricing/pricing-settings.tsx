"use client";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../../../lib/api/client";
import { useAuth } from "../../auth/auth-provider";
import { Card, Details, QueryState } from "../../../components/ui";

type PricingSettings = {
  markupBps: number;
  sellerCommissionBps: number;
  modelVersion: number;
};

export function PricingSettings() {
  const { user } = useAuth();
  const allowed = !!user?.roles?.includes("admin") && !user.reviewer;
  const query = useQuery({
    queryKey: ["pricing-settings", user?.id],
    queryFn: () =>
      apiRequest<{ settings: PricingSettings }>("/admin/settings/pricing", {
        method: "GET",
      }),
    enabled: allowed,
  });
  if (!allowed) return null;
  const settings = query.data?.settings;
  return (
    <Card>
      <h2 className="text-lg font-bold">Product pricing</h2>
      <p className="mt-2 mb-5 text-sm text-slate-600">
        Customer prices include the approved markup on the seller selling price.
        Sellers receive their entered price. Historical orders keep their saved
        commission.
      </p>
      <QueryState
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      {settings && (
        <Details
          values={{
            "Product markup": `${settings.markupBps / 100}%`,
            "New-order seller commission": `${settings.sellerCommissionBps / 100}%`,
            "Pricing version": settings.modelVersion,
          }}
        />
      )}
    </Card>
  );
}
