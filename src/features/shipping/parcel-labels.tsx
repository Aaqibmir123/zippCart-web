"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "../../lib/api/client";
import { useAuth } from "../auth/auth-provider";
import { useScreenActive } from "../../lib/hooks/use-page-active";
import { Button, Card, Field, Notice, QueryState } from "../../components/ui";

type Parcel = {
  id: string;
  awb: string | null;
  courierName?: string | null;
  items: { name: string; quantity: number }[];
};
type Labels = { officialLabelsAvailable: boolean; parcels: Parcel[] };

function AssignAwb({
  path,
  parcel,
  refresh,
}: {
  path: string;
  parcel: Parcel;
  refresh: () => Promise<unknown>;
}) {
  const [awb, setAwb] = useState("");
  const [courierName, setCourierName] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function save() {
    if (
      pending.current ||
      !confirmed ||
      !courierName.trim() ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(awb)
    )
      return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`${path}/${parcel.id}/awb`, {
        body: {
          awb,
          courierName: courierName.trim(),
          confirmManualBooking: true,
        },
      });
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not associate this AWB.",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <Field
        label="Actual booked courier name"
        value={courierName}
        maxLength={100}
        disabled={busy}
        onChange={(event) => setCourierName(event.target.value)}
      />
      <Field
        label="Manually booked AWB"
        value={awb}
        maxLength={128}
        disabled={busy}
        onChange={(event) => setAwb(event.target.value)}
      />
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={confirmed}
          disabled={busy}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        I verified this courier and AWB belong to this parcel in Rehbar. This
        association cannot be changed here.
      </label>
      <Button
        disabled={
          busy ||
          !confirmed ||
          !courierName.trim() ||
          !/^[a-zA-Z0-9_-]{1,128}$/.test(awb)
        }
        onClick={() => void save()}
      >
        {busy ? "Saving…" : "Associate AWB"}
      </Button>
      {error && <Notice error>{error}</Notice>}
    </div>
  );
}

export function ParcelLabels({
  orderId,
  admin = false,
}: {
  orderId: string;
  admin?: boolean;
}) {
  const { user } = useAuth();
  const active = useScreenActive();
  const path = admin
    ? `/admin/shipping/${orderId}/parcels`
    : `/seller/orders/${orderId}/parcels`;
  const query = useQuery({
    queryKey: ["parcel-labels", user?.id, admin, orderId],
    queryFn: ({ signal }) =>
      apiRequest<Labels>(`${path}/labels`, { method: "GET", signal }),
    enabled: active && !!user,
    retry: false,
    staleTime: 15000,
    gcTime: 0,
  });
  const [opening, setOpening] = useState("");
  const [error, setError] = useState("");
  const pending = useRef(false);
  const downloads = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const aborts = useRef(new Set<AbortController>());
  useEffect(() => {
    const urls = downloads.current,
      controllers = aborts.current;
    return () => {
      for (const controller of controllers) controller.abort();
      for (const [url, timer] of urls) {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, [orderId, user?.id, admin]);
  async function open(parcel: Parcel) {
    if (pending.current) return;
    const popup = window.open("about:blank", "_blank");
    if (!popup) {
      setError("Allow pop-ups to open and print the official label.");
      return;
    }
    popup.opener = null;
    pending.current = true;
    setOpening(parcel.id);
    setError("");
    const controller = new AbortController();
    aborts.current.add(controller);
    try {
      const pdf = await apiRequest<Blob>(
        `${path}/${parcel.id}/official-label`,
        {
          method: "GET",
          responseType: "pdf",
          signal: controller.signal,
          timeoutMs: 15000,
        },
      );
      if (controller.signal.aborted || popup.closed) {
        popup.close();
        return;
      }
      const url = URL.createObjectURL(pdf);
      const timer = setTimeout(() => {
        URL.revokeObjectURL(url);
        downloads.current.delete(url);
      }, 300000);
      downloads.current.set(url, timer);
      popup.location.replace(url);
    } catch (cause) {
      popup.close();
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : "The official label is unavailable.",
        );
    } finally {
      aborts.current.delete(controller);
      pending.current = false;
      setOpening("");
    }
  }
  return (
    <Card>
      <h2 className="mb-3 text-lg font-bold">Official courier labels</h2>
      <p className="mb-3 text-sm text-slate-600">
        Courier booking is manual. Packing manifests are separate documents.
      </p>
      <QueryState
        pending={query.isPending}
        error={query.error}
        retry={() => void query.refetch()}
      />
      {query.data && !query.data.officialLabelsAvailable && (
        <Notice>
          Official courier PDFs are not available yet. Saved AWBs remain
          visible.
        </Notice>
      )}
      {query.data?.parcels.length === 0 && (
        <Notice>
          This order has no confirmed parcel plan for AWB association.
        </Notice>
      )}
      {query.data?.parcels.map((parcel, index) => (
        <div
          key={parcel.id}
          className="space-y-3 border-t border-slate-100 py-4"
        >
          <h3 className="font-semibold">
            Parcel {index + 1} · {parcel.id.slice(-8)}
          </h3>
          <ul className="text-sm">
            {parcel.items.map((item, line) => (
              <li key={line}>
                {item.name} × {item.quantity}
              </li>
            ))}
          </ul>
          {parcel.awb ? (
            <div className="space-y-1 text-sm">
              <p>
                {parcel.courierName
                  ? `Courier: ${parcel.courierName}`
                  : "Courier details not recorded"}
              </p>
              <p className="break-all">AWB: {parcel.awb}</p>
            </div>
          ) : admin ? (
            <AssignAwb path={path} parcel={parcel} refresh={query.refetch} />
          ) : (
            <p className="text-sm">AWB awaiting Admin association.</p>
          )}
          {parcel.awb && (
            <Button
              variant="secondary"
              disabled={!query.data?.officialLabelsAvailable || !!opening}
              onClick={() => void open(parcel)}
            >
              {opening === parcel.id
                ? "Opening…"
                : "Open / print official label"}
            </Button>
          )}
        </div>
      ))}
      {error && <Notice error>{error}</Notice>}
    </Card>
  );
}
