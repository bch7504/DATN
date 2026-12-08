import { DocumentStatus } from "./api";

export type DocumentType = "PDF";
export type CourseMaterialType = "SLIDE_PDF" | "SUPPORTING_PDF" | "REFERENCE_PDF";

export interface TeacherDocument {
  id: string;
  title: string;
  fileName: string;
  fileType: DocumentType;
  materialType: CourseMaterialType;
  fileSize: number;
  status: DocumentStatus;
  totalPages: number;
  downloadUrl?: string;
  publishedOfferings: {
    offeringId: string;
    offeringCode: string;
    offeringName: string;
    publishedAt: string;
  }[];
  createdAt: string;
}

export interface MaterialPage {
  pageNumber: number;
  title: string;
  bullets: string[];
  notes?: string;
  isViewed?: boolean;
  hasNote?: boolean;
}

export interface PageNote {
  documentId: string;
  pageNumber: number;
  content: string;
  updatedAt: string | null;
}

export interface SlideTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SlideTextLayer {
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  items: SlideTextItem[];
}

export interface SlideSelectionBounds { x: number; y: number; width: number; height: number }
export interface TutorSelection {
  selectionId: string;
  markId?: string;
  documentId: string;
  documentVersion: number;
  pageNumber: number;
  kind: "ellipse" | "highlight" | "text";
  bounds: SlideSelectionBounds;
  rects?: SlideSelectionBounds[];
  text: string;
  state: "loading" | "ready" | "empty" | "error";
}

export type SlideMarkType = "ellipse" | "highlight" | "pen";
export interface SlideMarkPoint { x: number; y: number }
export interface SlideMark {
  id: string;
  type: SlideMarkType;
  color: string;
  /** Fraction of source page width, independent of screen zoom. */
  width: number;
  opacity: number;
  points: SlideMarkPoint[];
}
export interface PageAnnotations {
  documentId: string;
  documentVersion: number;
  pageNumber: number;
  revision: number;
  marks: SlideMark[];
  updatedAt: string | null;
}
export type SavePageAnnotations = Pick<PageAnnotations, "documentVersion" | "revision" | "marks">;

export interface PageCitation {
  documentId: string;
  documentName?: string;
  sourceRole?: "SLIDE" | "SUPPORTING";
  pageNumber: number;
  excerpt: string;
}

export interface TutorSources {
  primaryDocumentId: string;
  courseOfferingId: string;
  sources: Array<{ documentId: string; title: string; documentVersion: number; pageCount: number }>;
}

export interface CourseMaterialTutorResponse {
  conversationId: string | null;
  status: "ANSWERED" | "NO_EVIDENCE";
  answer: string | null;
  citations: PageCitation[];
  traceId?: string;
}

export interface CourseMaterialTutorMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  pageNumber: number;
  content: string;
  status: "ANSWERED" | "NO_EVIDENCE" | null;
  citations: PageCitation[];
  createdAt: string;
}

export interface CourseMaterialTutorHistory {
  conversationId: string | null;
  documentId: string;
  documentVersion: number;
  messages: CourseMaterialTutorMessage[];
}

export interface PersonalDocument {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  status: DocumentStatus;
  sha256?: string;
  uploadedAt: string;
  errorReason?: string;
}

export type TeacherLibraryItemType = "DOCUMENT" | "QUIZ" | "ASSIGNMENT";

export interface TeacherLibraryItem {
  id: string;
  itemType: TeacherLibraryItemType;
  itemId: string;
  title: string;
  status: string;
  addedAt: string;
}

export interface TeacherResourceLibrary {
  id: string;
  name: string;
  libraryType: "DEFAULT" | "SUBJECT" | "PRIVATE";
  subjectId: string | null;
  subjectCode: string | null;
  subjectName: string | null;
  items: TeacherLibraryItem[];
  createdAt: string;
}
