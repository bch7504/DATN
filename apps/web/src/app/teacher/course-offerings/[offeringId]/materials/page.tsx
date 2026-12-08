import TeacherDocumentLibrary from "@/app/teacher/documents/document-library";

/** Args: required promised offeringId route param. Input: direct class-owned material route.
 * Output: Promise<React.JSX.Element>, the Teacher library filtered by its authorized class.
 * Errors: Java access/loading errors are displayed by the library; this page performs no mutation. */
export default async function TeacherClassMaterialsPage({ params }: { params: Promise<{ offeringId: string }> }): Promise<React.JSX.Element> {
  const { offeringId } = await params;
  return <TeacherDocumentLibrary offeringId={offeringId} />;
}
