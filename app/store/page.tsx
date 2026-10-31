import { Suspense } from "react";
import StoreTable from "@/components/StoreTable";

export const metadata = { title: "Store - AssetTrack" };

export default function StorePage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white" />}>
      <StoreTable />
    </Suspense>
  );
}
