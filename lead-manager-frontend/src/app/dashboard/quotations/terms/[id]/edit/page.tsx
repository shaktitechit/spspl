import { TermsFormPage } from "@/components/quotations/shared/TermsFormPage";

export default async function EditTermsRoutePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <TermsFormPage
      mode="edit"
      termsId={id}
      portalHome="/dashboard"
    />
  );
}
