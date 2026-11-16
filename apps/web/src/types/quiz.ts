/**
 * Quiz & Assessment Data Types conforming to docs/api-plan.md Section 4.6 & 4.7
 * MCQ_SINGLE: 1 correct option among choices, Java backend owns lifecycle & scoring.
 */

export interface QuizOption {
  id: string; // e.g., "A", "B", "C", "D"
  text: string;
}

export interface QuizCitation {
  documentId: string;
  documentName: string;
  pageNumber?: number;
  excerpt?: string;
}

export interface QuizQuestionImage {
  id: string;
  url: string;
  altText: string;
}

export interface QuizQuestion {
  id: string;
  questionText: string;
  type: "MCQ_SINGLE";
  options: QuizOption[];
  correctOptionId: string; // "A" | "B" | "C" | "D"
  explanation: string;
  citation?: QuizCitation;
  image?: QuizQuestionImage;
}

export type QuizDraftStatus = "GENERATING" | "REVIEW_REQUIRED" | "READY" | "PUBLISHED" | "REJECTED" | "GENERATION_FAILED";

export interface QuizDraft {
  id: string;
  prompt: string;
  sourceDocumentIds: string[];
  status: QuizDraftStatus;
  questions: QuizQuestion[];
  createdAt: string;
}

export interface Quiz {
  id: string;
  title: string;
  courseOfferingId?: string; // null or empty for PERSONAL quiz
  courseOfferingCode?: string;
  isPersonal: boolean;
  questionCount: number;
  questions: QuizQuestion[];
  createdAt: string;
  acceptedAt?: string;
  attemptCount?: number;
  highestScore?: number | null;
}

export interface QuizAttemptAnswer {
  questionId: string;
  selectedOptionId: string;
  isCorrect: boolean;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  attemptNumber: number;
  score: number;
  maxScore: number;
  percentage: number;
  completedAt: string;
  answers: QuizAttemptAnswer[];
}

export interface CreateQuizDraftRequest {
  prompt: string;
  sourceDocumentIds: string[]; // 1 to 10 READY docs
}

export interface AcceptQuizRequest {
  destinationType: "COURSE_OFFERING" | "PERSONAL";
  courseOfferingId?: string;
}

export interface SubmitQuizAttemptRequest {
  quizId: string;
  answers: {
    questionId: string;
    selectedOptionId: string;
  }[];
}

export interface TakingOptionDTO {
  index: number;
  text: string;
}

export interface TakingQuestionDTO {
  id: string;
  questionOrder: number;
  questionText: string;
  options: TakingOptionDTO[];
  image?: QuizQuestionImage | null;
}

export interface StartQuizAttemptResponse {
  attemptId: string;
  quizId: string;
  quizTitle: string;
  startedAt: string;
  totalQuestions: number;
  questions: TakingQuestionDTO[];
}

export interface SubmitAttemptResponse {
  attemptId: string;
  quizId: string;
  score: number;
  correctAnswersCount: number;
  totalQuestionsCount: number;
  completedAt: string;
  questionReviews: QuizQuestionReviewDTO[];
}

export interface QuizQuestionReviewDTO {
  questionId: string;
  questionOrder: number;
  questionText: string;
  options: TakingOptionDTO[];
  selectedOptionIndex: number | null;
  correctOptionIndex: number;
  isCorrect: boolean;
  explanation: string;
  citations: Array<{ documentId: string; pageNumber: number; excerpt: string }>;
  image?: QuizQuestionImage | null;
}
