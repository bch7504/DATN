import { redirect } from "next/navigation";

/** Args: required promised legacy offeringId route param. Input: an old class-library URL.
 * Output: Promise<never>; replace redirect to the class-owned materials route, no API/mutations.
 * Errors: Next handles malformed params; Java authorization remains on the destination. */
export default async function LegacyClassMaterialPage({ params }: { params: Promise<{ offeringId: string }> }): Promise<never> {
  const { offeringId } = await params;
  redirect(`/teacher/course-offerings/${encodeURIComponent(offeringId)}/materials`);
}
