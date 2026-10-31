import GatePassDetail from "@/components/GatePassDetail";

export const metadata = { title: "Gate Pass - AssetTrack" };

export default async function GatePassPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <GatePassDetail id={id} />;
}
