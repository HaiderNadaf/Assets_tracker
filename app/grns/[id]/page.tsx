import GrnDetail from "@/components/GrnDetail";

export const metadata = { title: "GRN - AssetTrack" };

export default async function GrnPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GrnDetail id={id} />;
}
