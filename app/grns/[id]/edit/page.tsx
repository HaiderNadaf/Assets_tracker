import EditGrnClient from "./EditGrnClient";

export const metadata = { title: "Edit GRN - AssetTrack" };

export default async function EditGrnPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditGrnClient id={id} />;
}
