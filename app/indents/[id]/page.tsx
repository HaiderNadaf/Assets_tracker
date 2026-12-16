import IndentDetail from "@/components/IndentDetail";

export const metadata = { title: "Indent - AssetTrack" };

export default async function IndentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IndentDetail id={id} />;
}
