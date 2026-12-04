import { useInfiniteQuery } from "@tanstack/react-query";
import { useAuth } from "../../auth/auth-provider";
import { useScreenActive } from "../../../lib/hooks/use-page-active";
import type { OperationsQueue } from "../../../lib/contracts/operations";
import { sellerOrderApi } from "./orders-api";

export function useSellerOrders(queue: OperationsQueue = "all") {
  const { user } = useAuth();
  const active = useScreenActive();
  return useInfiniteQuery({
    queryKey: ["seller-orders", user?.id, queue],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      sellerOrderApi.list(pageParam, queue, signal),
    getNextPageParam: (last) => last.nextPage ?? undefined,
    enabled: active && !!user,
    staleTime: 30000,
    refetchInterval: active ? 30000 : false,
  });
}
