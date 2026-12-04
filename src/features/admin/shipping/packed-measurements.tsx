"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../../../lib/api/client";
import { useAuth } from "../../auth/auth-provider";
import { Button, Notice, QueryState } from "../../../components/ui";
import { money } from "../../../lib/format";

type Measurements = { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number };
type Remittance = { collectedPaise: number; remittedPaise: number; otherDeductionsPaise: number; reference: string };
type Parcel = { id: string; storeId: string; estimated: boolean; estimate: Measurements;
  actual: { measurements: Measurements; actualShippingCostPaise: number | null; actualCodCostPaise: number | null;
    codRemittance?: Remittance | null; revision: number } | null;
  reconciliation?: { reviewRequired: boolean; reviewStatus: 'required' | 'pending' | 'clear'; discrepancies: string[];
    quotedProviderCodFeePaise: number | null; customerCodRecoveryGapPaise: number | null;
    cod: { originalCollectPaise: number; quotedAfterCodFeePaise: number | null; expectedRemittancePaise: number | null;
      collectionVariancePaise: number | null; remittanceVariancePaise: number | null } | null };
  variance: { weightGrams: number; chargeableKg: number; shippingCostPaise: number | null; codCostPaise: number | null } | null };
type Result = { orderId: string; parcels: Parcel[] };

export function PackedMeasurements({ orderId }: { orderId: string }) {
  const { user } = useAuth();
  const query = useQuery({ queryKey: ["packed-measurements", user?.id, orderId],
    queryFn: () => apiRequest<Result>(`/admin/packing/orders/${orderId}`, { method: "GET" }),
    enabled: !!user?.roles?.includes("admin") && !user.reviewer, retry: false });
  return <div className="mt-5 border-t pt-4"><h3 className="font-semibold">Actual packed measurements</h3>
    <p className="mt-2 text-sm text-slate-600">Record measurements and confirmed courier costs after packing. This does not change the customer charge, COD allocation, refund or seller payout.</p>
    <QueryState pending={query.isPending} error={query.error} retry={() => void query.refetch()} />
    {query.data?.parcels.map((parcel, index) => <ActualForm key={`${parcel.id}:${parcel.actual?.revision ?? 0}`} parcel={parcel} orderId={orderId} index={index} />)}
  </div>;
}
function ActualForm({ parcel, orderId, index }: { parcel: Parcel; orderId: string; index: number }) {
  const client = useQueryClient();
  const [measurements, setMeasurements] = useState<Measurements>(parcel.actual?.measurements ?? {
    weightGrams: Number.NaN, lengthCm: Number.NaN, widthCm: Number.NaN, heightCm: Number.NaN });
  const [shipping, setShipping] = useState(parcel.actual?.actualShippingCostPaise == null ? "" : String(parcel.actual.actualShippingCostPaise / 100));
  const [cod, setCod] = useState(parcel.reconciliation?.cod === null ? "0"
    : parcel.actual?.actualCodCostPaise == null ? "" : String(parcel.actual.actualCodCostPaise / 100));
  const [recordRemittance, setRecordRemittance] = useState(!!parcel.actual?.codRemittance);
  const [remittance, setRemittance] = useState(() => ({
    collectedPaise: parcel.actual?.codRemittance ? String(parcel.actual.codRemittance.collectedPaise / 100) : "",
    remittedPaise: parcel.actual?.codRemittance ? String(parcel.actual.codRemittance.remittedPaise / 100) : "",
    otherDeductionsPaise: parcel.actual?.codRemittance ? String(parcel.actual.codRemittance.otherDeductionsPaise / 100) : "",
    reference: parcel.actual?.codRemittance?.reference ?? "" }));
  const save = useMutation({ mutationFn: () => apiRequest(`/admin/packing/orders/${orderId}/parcels/${parcel.id}`, {
    method: "PATCH", body: { expectedRevision: parcel.actual?.revision ?? 0, measurements,
      actualShippingCostPaise: shipping === "" ? null : Math.round(Number(shipping) * 100),
      actualCodCostPaise: cod === "" ? null : Math.round(Number(cod) * 100),
      codRemittance: !recordRemittance ? null : { reference: remittance.reference,
        collectedPaise: Math.round(Number(remittance.collectedPaise) * 100),
        remittedPaise: Math.round(Number(remittance.remittedPaise) * 100),
        otherDeductionsPaise: Math.round(Number(remittance.otherDeductionsPaise) * 100) } } }), retry: false,
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ["packed-measurements"] }); } });
  return <form className="mt-4 space-y-3 rounded-xl border p-4" onSubmit={event => { event.preventDefault(); if (!save.isPending) save.mutate(); }}>
    <h4 className="font-semibold">Parcel {index + 1} · {parcel.estimated ? "Combined estimate" : "Saved product packing"}</h4>
    {parcel.reconciliation?.reviewRequired && <Notice error>Financial review required: {parcel.reconciliation.discrepancies.map(value => value.replaceAll('_', ' ')).join(', ')}. Customer charges and seller earnings remain unchanged.</Notice>}
    {parcel.reconciliation?.reviewStatus === 'pending' && <Notice>Reconciliation pending: record confirmed courier costs and, for COD, the remittance statement.</Notice>}
    <p className="text-sm text-slate-600">Original: {parcel.estimate.weightGrams} g · {parcel.estimate.lengthCm} × {parcel.estimate.widthCm} × {parcel.estimate.heightCm} cm</p>
    <fieldset disabled={save.isPending} className="flex flex-wrap gap-3">
      {(["weightGrams", "lengthCm", "widthCm", "heightCm"] as const).map(field => <label key={field} className="text-sm">
        {field === "weightGrams" ? "Actual weight (g)" : field.replace("Cm", " (cm)")}
        <input type="number" required min={field === "weightGrams" ? 1 : 0.01} max={field === "weightGrams" ? 1000000 : 1000}
          step={field === "weightGrams" ? 1 : 0.01} className="ml-2 w-28 rounded border p-2"
          value={Number.isFinite(measurements[field]) ? measurements[field] : ""}
          onChange={event => setMeasurements({ ...measurements, [field]: event.target.valueAsNumber })} /></label>)}
      <label>Actual courier shipping (₹)<input type="number" min="0" step="0.01" className="ml-2 w-28 rounded border p-2" value={shipping} onChange={e => setShipping(e.target.value)} /></label>
      <label>Actual courier COD fee (₹)<input type="number" required={recordRemittance} disabled={parcel.reconciliation?.cod === null} min="0" step="0.01" className="ml-2 w-28 rounded border p-2" value={cod} onChange={e => setCod(e.target.value)} /></label>
    </fieldset>
    {parcel.reconciliation?.cod && <fieldset disabled={save.isPending} className="space-y-3">
      <label className="flex gap-2"><input type="checkbox" checked={recordRemittance} onChange={e => setRecordRemittance(e.target.checked)} />Record COD remittance from courier statement</label>
      <p className="text-sm text-slate-600">Original COD allocation: {money(parcel.reconciliation.cod.originalCollectPaise / 100)}. Enter other statement deductions explicitly, including shipping if deducted. This record does not settle the order or seller balance.</p>
      {recordRemittance && <div className="flex flex-wrap gap-3">
        {(["collectedPaise", "remittedPaise", "otherDeductionsPaise"] as const).map(field => <label key={field}>
          {field === "collectedPaise" ? "Actual COD collected (₹)" : field === "remittedPaise" ? "Actual COD remitted (₹)" : "Other statement deductions (₹)"}
          <input type="number" required min="0" step="0.01" className="ml-2 w-28 rounded border p-2" value={remittance[field]}
            onChange={e => setRemittance({ ...remittance, [field]: e.target.value })} /></label>)}
        <label>Statement reference<input required maxLength={120} className="ml-2 rounded border p-2" value={remittance.reference}
          onChange={e => setRemittance({ ...remittance, reference: e.target.value })} /></label>
      </div>}
      {parcel.reconciliation.cod.expectedRemittancePaise != null && <p className="text-sm">
        Expected after recorded deductions: {money(parcel.reconciliation.cod.expectedRemittancePaise / 100)};
        remittance difference: {money((parcel.reconciliation.cod.remittanceVariancePaise ?? 0) / 100)};
        collection difference from original order: {money((parcel.reconciliation.cod.collectionVariancePaise ?? 0) / 100)}.
      </p>}
    </fieldset>}
    {parcel.reconciliation?.customerCodRecoveryGapPaise != null && <p className="text-sm">Customer COD recovery minus actual courier COD cost: {money(parcel.reconciliation.customerCodRecoveryGapPaise / 100)}.</p>}
    {parcel.variance && <p className="text-sm">Difference from original: {parcel.variance.weightGrams} g; {parcel.variance.chargeableKg} kg chargeable;
      shipping cost {parcel.variance.shippingCostPaise == null ? "not recorded" : money(parcel.variance.shippingCostPaise / 100)};
      COD cost {parcel.variance.codCostPaise == null ? "not recorded" : money(parcel.variance.codCostPaise / 100)}.</p>}
    {save.error && <Notice error>{save.error.message}</Notice>}
    <Button type="submit" disabled={save.isPending}>Save actual measurements</Button>
  </form>;
}
