import EditIndentClient from "./EditIndentClient";

export const metadata = { title: "Edit Indent - AssetTrack" };

export default async function EditIndentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditIndentClient id={id} />;
}
