import { redirect } from "next/navigation";

/** Args: required promised legacy search params, with optional offeringId string/string[].
 * Input: retired publication-editor URL. Output: Promise<never>; replace redirect to that class's materials,
 * or the Teacher library when there is no single target. No API call or publication mutation.
 * Errors: malformed/repeated offeringId falls back; Java authorizes data at the destination. */
export default async function LegacyPublicationPage({ searchParams }: {
  searchParams: Promise<{ offeringId?: string | string[] }>;
}): Promise<never> {
  const { offeringId } = await searchParams;
  redirect(typeof offeringId === "string" && offeringId.trim()
    ? `/teacher/course-offerings/${encodeURIComponent(offeringId)}/materials` : "/teacher/documents");
}
