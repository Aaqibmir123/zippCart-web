"use client";
import { Card, Details } from "../../../components/ui";
import { ProductDeliveryChecker } from "../../../components/product-delivery-checker";
import { shippingWeightPreview } from "../../../lib/contracts/logistics";
import { productReviewApi, type ProductReview } from "./products-api";

export function ProductRatePreview({
  product,
  disabled,
}: {
  product: ProductReview;
  disabled: boolean;
}) {
  const shipping = product.shipping,
    measurements = shipping?.profile;
  const weights = measurements ? shippingWeightPreview(measurements) : null;
  return (
    <Card>
      <h2 className="mb-4 font-semibold">
        Shipping preview - {product.submitted.name}
      </h2>
      <Details
        values={{
          Seller: product.storeName,
          "Pickup PIN": product.pickupPin ?? "Complete store address",
          Packaging:
            shipping?.packaging?.type?.replaceAll("_", " ") ?? "Not recorded",
          "Packed weight": measurements
            ? `${measurements.weightGrams} g`
            : "Not recorded",
          Dimensions: measurements
            ? `${measurements.lengthCm} × ${measurements.widthCm} × ${measurements.heightCm} cm`
            : "Not recorded",
          "Chargeable weight": weights
            ? `${weights.chargeableKg} kg`
            : "Not recorded",
        }}
      />
      <div className="mt-5">
        <ProductDeliveryChecker
          productId={product.id}
          revision={shipping?.revision ?? 0}
          canCheck={shipping?.usable === true && !!product.pickupPin}
          disabled={disabled}
          audience="admin"
          api={productReviewApi}
        />
      </div>
    </Card>
  );
}
