"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../../lib/api/client";
import { useAuth } from "../../auth/auth-provider";
import { Button, Card, Notice, QueryState } from "../../../components/ui";

type Dimensions = { lengthCm: number; widthCm: number; heightCm: number };
type Profile = {
  key: "small" | "medium" | "large";
  inner: Dimensions;
  outer: Dimensions;
  maxWeightGrams: number;
  maxUnits: number;
  usableVolumePercent: number;
  verified?: boolean;
};
type Settings = {
  packagingAllowanceGrams: number;
  profiles: Profile[];
  compatibilityGroups: {
    name: string;
    productIds: string[];
    allowRotation: boolean;
  }[];
};
type Response = { packing: { revision: number; settings: Settings | null } };
const blank = (): Settings => ({
  packagingAllowanceGrams: Number.NaN,
  profiles: (["small", "medium", "large"] as const).map((key) => ({
    key,
    inner: { lengthCm: Number.NaN, widthCm: Number.NaN, heightCm: Number.NaN },
    outer: { lengthCm: Number.NaN, widthCm: Number.NaN, heightCm: Number.NaN },
    maxWeightGrams: Number.NaN,
    maxUnits: Number.NaN,
    usableVolumePercent: Number.NaN,
    verified: false,
  })),
  compatibilityGroups: [],
});
const numeric = (value: number) => (Number.isFinite(value) ? value : "");
export function PackingSettings() {
  const { user } = useAuth(),
    client = useQueryClient();
  const allowed = !!user?.roles?.includes("admin") && !user.reviewer;
  const key = ["packing-settings", user?.id];
  const query = useQuery({
    queryKey: key,
    queryFn: () =>
      apiRequest<Response>("/admin/settings/packing", { method: "GET" }),
    enabled: allowed,
  });
  const [draft, setDraft] = useState<{
    revision: number;
    settings: Settings;
  } | null>(null);
  const save = useMutation({
    mutationFn: (body: { expectedRevision: number; settings: Settings }) =>
      apiRequest<Response>("/admin/settings/packing", {
        method: "PATCH",
        body,
      }),
    retry: false,
    onSuccess: (data) => {
      client.setQueryData(key, data);
      setDraft(null);
    },
    onError: () => {
      void query.refetch();
    },
  });
  if (!allowed) return null;
  const current = query.data?.packing;
  const value = draft?.settings ?? current?.settings ?? blank();
  const edit = (change: (settings: Settings) => void) => {
    const next = structuredClone(value);
    change(next);
    setDraft({
      revision: draft?.revision ?? current?.revision ?? 0,
      settings: next,
    });
    save.reset();
  };
  return (
    <Card>
      <h2 className="text-lg font-bold">Combined parcel packaging</h2>
      <Notice>
        Live courier pricing stays disabled. These are packing estimates, not
        courier limits. Unlisted products stay separate; single-unit parcels use
        saved packed measurements.
      </Notice>
      <QueryState
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      {current && (
        <form
          className="mt-4 space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!save.isPending && !query.isFetching)
              save.mutate({
                expectedRevision: draft?.revision ?? current.revision,
                settings: value,
              });
          }}
        >
          <fieldset disabled={save.isPending} className="space-y-5">
            <label className="block">
              Outer packaging allowance (g)
              <input
                className="ml-3 rounded border p-2"
                type="number"
                min="0"
                max="100000"
                required
                value={numeric(value.packagingAllowanceGrams)}
                onChange={(e) =>
                  edit((s) => {
                    s.packagingAllowanceGrams = e.target.valueAsNumber;
                    s.profiles.forEach((p) => {
                      p.verified = false;
                    });
                  })
                }
              />
            </label>
            {value.profiles.map((profile, index) => (
              <div key={profile.key} className="rounded-xl border p-4">
                <h3 className="mb-3 font-semibold capitalize">{profile.key}</h3>
                {(["inner", "outer"] as const).map((kind) => (
                  <div key={kind} className="mb-3 flex flex-wrap gap-3">
                    {(["lengthCm", "widthCm", "heightCm"] as const).map(
                      (side) => (
                        <label key={side} className="text-sm">
                          {kind} {side.replace("Cm", " (cm)")}
                          <input
                            type="number"
                            required
                            min="0.01"
                            max="1000"
                            step="0.01"
                            className="ml-2 w-24 rounded border p-2"
                            value={numeric(profile[kind][side])}
                            onChange={(e) =>
                              edit((s) => {
                                s.profiles[index][kind][side] =
                                  e.target.valueAsNumber;
                                s.profiles[index].verified = false;
                              })
                            }
                          />
                        </label>
                      ),
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap gap-3">
                  {(
                    [
                      "maxWeightGrams",
                      "maxUnits",
                      "usableVolumePercent",
                    ] as const
                  ).map((field) => (
                    <label key={field} className="text-sm">
                      {field === "maxWeightGrams"
                        ? "Max packed weight (g)"
                        : field === "maxUnits"
                          ? "Max units"
                          : "Usable volume (%)"}
                      <input
                        type="number"
                        required
                        min={field === "maxUnits" ? 2 : 1}
                        max={
                          field === "maxWeightGrams"
                            ? 1000000
                            : field === "maxUnits"
                              ? 200
                              : 100
                        }
                        className="ml-2 w-28 rounded border p-2"
                        value={numeric(profile[field])}
                        onChange={(e) =>
                          edit((s) => {
                            s.profiles[index][field] = e.target.valueAsNumber;
                            s.profiles[index].verified = false;
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
                <label className="mt-3 flex gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={profile.verified === true}
                    onChange={(e) =>
                      edit((s) => {
                        s.profiles[index].verified = e.target.checked;
                      })
                    }
                  />
                  I verified this physical packaging profile and allowance.
                  Enable it for combined estimates.
                </label>
              </div>
            ))}
            <h3 className="font-semibold">Approved compatibility groups</h3>
            <p className="text-sm text-slate-600">
              Only products in the same group may share a parcel. Enter existing
              product IDs. Rotation needs explicit approval.
            </p>
            {value.compatibilityGroups.map((group, index) => (
              <div key={index} className="space-y-3 rounded-xl border p-4">
                <label className="block">
                  Group name
                  <input
                    required
                    maxLength={60}
                    className="ml-2 rounded border p-2"
                    value={group.name}
                    onChange={(e) =>
                      edit((s) => {
                        s.compatibilityGroups[index].name = e.target.value;
                      })
                    }
                  />
                </label>
                <label className="block">
                  Product IDs (comma separated)
                  <textarea
                    required
                    className="mt-2 block w-full rounded border p-2"
                    value={group.productIds.join(",")}
                    onChange={(e) =>
                      edit((s) => {
                        s.compatibilityGroups[index].productIds = e.target.value
                          .split(",")
                          .map((id) => id.trim());
                      })
                    }
                  />
                </label>
                <label className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={group.allowRotation}
                    onChange={(e) =>
                      edit((s) => {
                        s.compatibilityGroups[index].allowRotation =
                          e.target.checked;
                      })
                    }
                  />
                  Allow rotation
                </label>
                <Button
                  variant="secondary"
                  onClick={() =>
                    edit((s) => {
                      s.compatibilityGroups.splice(index, 1);
                    })
                  }
                >
                  Remove group
                </Button>
              </div>
            ))}
            <Button
              variant="secondary"
              onClick={() =>
                edit((s) => {
                  s.compatibilityGroups.push({
                    name: "",
                    productIds: [],
                    allowRotation: false,
                  });
                })
              }
            >
              Add compatibility group
            </Button>
          </fieldset>
          {save.error && <Notice error>{save.error.message}</Notice>}
          {save.isSuccess && (
            <Notice>Packaging saved. Live pricing remains disabled.</Notice>
          )}
          <Button
            type="submit"
            disabled={save.isPending || query.isFetching || query.isError}
          >
            Save packaging settings
          </Button>
        </form>
      )}
    </Card>
  );
}
