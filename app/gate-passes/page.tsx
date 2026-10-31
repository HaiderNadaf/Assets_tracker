import { Suspense } from "react";
import GatePassTable from "@/components/GatePassTable";

export const metadata = { title: "Gate Passes - AssetTrack" };

export default function GatePassesPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-white" />}>
      <GatePassTable />
    </Suspense>
  );
}
