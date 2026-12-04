"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../../lib/api/client";
import { useAuth } from "../../auth/auth-provider";
import { Button, Card, Notice, QueryState } from "../../../components/ui";

type PricingSettings = {
  markupPaise: 2000 | 3000;
  revision: number;
  customerMarkupEnabled: boolean;
  updatedAt: string | null;
};

export function PricingSettings() {
  const { user } = useAuth();
  const client = useQueryClient();
  const allowed = !!user?.roles?.includes("admin") && !user.reviewer;
  const query = useQuery({
    queryKey: ["pricing-settings", user?.id],
    queryFn: () =>
      apiRequest<{ settings: PricingSettings }>("/admin/settings/pricing", {
        method: "GET",
      }),
    enabled: allowed,
  });
  const [selected, setSelected] = useState<2000 | 3000 | null>(null);
  const save = useMutation({
    mutationFn: (input: { markupPaise: number; expectedRevision: number }) =>
      apiRequest<{ settings: PricingSettings }>("/admin/settings/pricing", {
        method: "PATCH",
        body: input,
      }),
    onSuccess: async (data) => {
      client.setQueryData(["pricing-settings", user?.id], data);
      setSelected(null);
      await client.invalidateQueries({ queryKey: ["pricing-settings"] });
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: ["pricing-settings"] });
    },
  });
  if (!allowed) return null;
  const settings = query.data?.settings;
  return (
    <Card>
      <h2 className="text-lg font-bold">Product markup</h2>
      <p className="mt-2 text-sm text-slate-600">
        Fixed markup per product unit. Seller prices and the 12% seller
        commission stay separate.
      </p>
      <Notice>
        Customer markup is disabled pending financial and accounting approval.
        Saving this setting does not change customer prices.
      </Notice>
      <QueryState
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      {settings && (
        <form
          className="mt-5 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (save.isPending || query.isFetching || query.isError) return;
            save.mutate({
              markupPaise: selected ?? settings.markupPaise,
              expectedRevision: settings.revision,
            });
          }}
        >
          <fieldset disabled={save.isPending}>
            <legend className="mb-3 text-sm font-semibold">
              Markup per unit
            </legend>
            <div className="flex gap-5">
              {([2000, 3000] as const).map((value) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="markup"
                    value={value}
                    checked={(selected ?? settings.markupPaise) === value}
                    onChange={() => {
                      setSelected(value);
                      save.reset();
                    }}
                  />
                  ₹{value / 100}
                </label>
              ))}
            </div>
          </fieldset>
          {save.error && <Notice error>{save.error.message}</Notice>}
          {save.isSuccess && (
            <Notice>Markup saved. Customer prices remain unchanged.</Notice>
          )}
          <Button
            type="submit"
            disabled={save.isPending || query.isFetching || query.isError}
          >
            Save markup
          </Button>
        </form>
      )}
    </Card>
  );
}
