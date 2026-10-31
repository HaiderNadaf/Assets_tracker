import StoreItemDetail from "@/components/StoreItemDetail";

export const metadata = { title: "Stock Item - AssetTrack" };

export default async function StoreItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <StoreItemDetail id={id} />;
}
