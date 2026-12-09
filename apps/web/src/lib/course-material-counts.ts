import type { TeacherDocument } from "@/types/material";

/**
 * Args: published Course Material metadata returned by the authenticated Java API.
 * Input: each document's ID and authorized publishedOfferings, including all material types.
 * Output: unique document count per offering. A PDF shared by two classes counts once in each class.
 * Errors: none for the typed API response. Pure calculation without requests or data changes.
 */
export function countMaterialsByOffering(documents: readonly TeacherDocument[]): Record<string, number> {
  const documentIdsByOffering = new Map<string, Set<string>>();
  for (const document of documents) {
    for (const publication of document.publishedOfferings) {
      let documentIds = documentIdsByOffering.get(publication.offeringId);
      if (!documentIds) {
        documentIds = new Set<string>();
        documentIdsByOffering.set(publication.offeringId, documentIds);
      }
      documentIds.add(document.id);
    }
  }
  return Object.fromEntries(
    Array.from(documentIdsByOffering, ([offeringId, documentIds]) => [offeringId, documentIds.size]),
  );
}
