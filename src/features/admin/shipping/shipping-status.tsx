export function ShippingStatus({ status }: { status: string }) {
  const tone =
    status === "delivered"
      ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
      : status === "cancelled"
        ? "bg-slate-100 text-slate-700 ring-slate-200"
        : status === "out_for_delivery"
          ? "bg-orange-50 text-orange-800 ring-orange-200"
          : status === "dispatched"
            ? "bg-purple-50 text-purple-800 ring-purple-200"
            : "bg-pink-50 text-pink-800 ring-pink-200";
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${tone}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}
