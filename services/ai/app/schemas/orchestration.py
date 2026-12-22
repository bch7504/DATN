"""Structured contracts for the Personal Document Single Orchestrator Agent."""

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

from app.schemas.grounding import Citation, QuizDraft, QuizGenerationArgs


class OrchestrationModel(BaseModel):
    """Base model with immutable fields and camelCase wire aliases."""

    model_config = ConfigDict(
        frozen=True,
        extra="forbid",
        str_strip_whitespace=True,
        alias_generator=to_camel,
        populate_by_name=True,
        serialize_by_alias=True,
    )


class AssistantTool(StrEnum):
    """Only tools the Personal Document Assistant may select."""

    ASK_DOCUMENT = "ASK_DOCUMENT"
    SUMMARIZE_DOCUMENT = "SUMMARIZE_DOCUMENT"
    GENERATE_QUIZ = "GENERATE_QUIZ"
    IMPORT_QUIZ_FROM_TEXT = "IMPORT_QUIZ_FROM_TEXT"
    NEEDS_CLARIFICATION = "NEEDS_CLARIFICATION"


class ConversationRole(StrEnum):
    """Allowed roles in the bounded conversation window supplied by Java."""

    USER = "USER"
    ASSISTANT = "ASSISTANT"


class ConversationTurn(OrchestrationModel):
    """One sanitized conversation turn used only for intent and context."""

    role: ConversationRole
    content: str = Field(min_length=1, max_length=4000)


class ContextualizedQuery(OrchestrationModel):
    """Standalone retrieval query derived from bounded, untrusted conversation context."""

    query: str = Field(min_length=1, max_length=2000)


class SummaryTargetKind(StrEnum):
    """Requested scope, never an authorization grant."""

    ALL_SELECTED = "ALL_SELECTED"
    DOCUMENT = "DOCUMENT"
    CHAPTER = "CHAPTER"
    PAGE_RANGE = "PAGE_RANGE"
    UNRESOLVED = "UNRESOLVED"


class SummaryTarget(OrchestrationModel):
    """Structured request to narrow an already-authorized summary scope."""

    kind: SummaryTargetKind
    document_names: tuple[str, ...] = Field(default=(), max_length=10)
    chapter_number: int | None = Field(default=None, ge=1, le=999)
    chapter_title: str | None = Field(default=None, min_length=1, max_length=300)
    start_page: int | None = Field(default=None, ge=1, le=5000)
    end_page: int | None = Field(default=None, ge=1, le=5000)

    @model_validator(mode="after")
    def validate_target(self) -> "SummaryTarget":
        """Check target shape; return validated intent or raise ValueError."""
        if any(not name.strip() or len(name) > 500 for name in self.document_names):
            raise ValueError("invalid summary document name")
        if self.kind is SummaryTargetKind.CHAPTER:
            if self.chapter_number is None and self.chapter_title is None:
                raise ValueError("chapter target needs a number or title")
        elif self.chapter_number is not None or self.chapter_title is not None:
            raise ValueError("chapter fields require CHAPTER")
        if self.kind is SummaryTargetKind.PAGE_RANGE:
            if self.start_page is None or self.end_page is None or self.end_page < self.start_page:
                raise ValueError("page range requires ordered start and end")
        elif self.start_page is not None or self.end_page is not None:
            raise ValueError("page fields require PAGE_RANGE")
        if self.kind is SummaryTargetKind.DOCUMENT and not self.document_names:
            raise ValueError("document target requires names")
        if self.kind in {SummaryTargetKind.ALL_SELECTED, SummaryTargetKind.UNRESOLVED}:
            if self.document_names:
                raise ValueError("all-selected/unresolved target cannot name documents")
        return self


class IntentDecision(OrchestrationModel):
    """Provider decision that remains subject to deterministic validation."""

    selected_tool: AssistantTool
    confidence: float = Field(ge=0.0, le=1.0)
    quiz_args: QuizGenerationArgs | None = None
    summary_args: SummaryTarget | None = None
    clarification_question: str | None = Field(default=None, min_length=1, max_length=300)

    @model_validator(mode="after")
    def validate_tool_arguments(self) -> "IntentDecision":
        """Require only the arguments appropriate for the selected tool.

        Args:
            None. Pydantic supplies the validated model instance.

        Returns:
            This validated decision.

        Raises:
            ValueError: If required arguments are missing or irrelevant fields
                are supplied for another tool.
        """

        if self.selected_tool is not AssistantTool.GENERATE_QUIZ and self.quiz_args is not None:
            raise ValueError("quiz_args is only valid for GENERATE_QUIZ")

        if (
            self.selected_tool is not AssistantTool.SUMMARIZE_DOCUMENT
            and self.summary_args is not None
        ):
            raise ValueError("summary_args is only valid for SUMMARIZE_DOCUMENT")

        if self.selected_tool is AssistantTool.NEEDS_CLARIFICATION:
            if self.clarification_question is None:
                raise ValueError("NEEDS_CLARIFICATION requires a question")
        elif self.clarification_question is not None:
            raise ValueError("clarification question is only valid when clarification is needed")
        return self


class AssistantRunStatus(StrEnum):
    """User-visible outcomes of one Personal Assistant run."""

    ANSWERED = "ANSWERED"
    SUMMARIZED = "SUMMARIZED"
    QUIZ_CREATED = "QUIZ_CREATED"
    NEEDS_CLARIFICATION = "NEEDS_CLARIFICATION"
    NO_EVIDENCE = "NO_EVIDENCE"


class AssistantRunResult(OrchestrationModel):
    """Structured result returned to Java after one orchestrated operation."""

    selected_tool: AssistantTool
    status: AssistantRunStatus
    answer: str | None = None
    citations: tuple[Citation, ...] = ()
    quiz: QuizDraft | None = None
    clarification_question: str | None = None

    @model_validator(mode="after")
    def validate_result_payload(self) -> "AssistantRunResult":
        """Ensure each status exposes only its allowed payload.

        Args:
            None. Pydantic supplies the validated model instance.

        Returns:
            This validated result.

        Raises:
            ValueError: If result status and payload are inconsistent.
        """

        if self.status in {AssistantRunStatus.ANSWERED, AssistantRunStatus.SUMMARIZED}:
            if self.answer is None or not self.citations or self.quiz is not None:
                raise ValueError("answer outcomes require text and citations only")
            if self.clarification_question is not None:
                raise ValueError("answer outcomes cannot contain clarification")
            expected_tool = (
                AssistantTool.ASK_DOCUMENT
                if self.status is AssistantRunStatus.ANSWERED
                else AssistantTool.SUMMARIZE_DOCUMENT
            )
            if self.selected_tool is not expected_tool:
                raise ValueError("tool does not match answer status")
        elif self.status is AssistantRunStatus.QUIZ_CREATED:
            if self.quiz is None or self.answer is not None or self.citations:
                raise ValueError("QUIZ_CREATED requires only a quiz payload")
            if (
                self.selected_tool
                not in {AssistantTool.GENERATE_QUIZ, AssistantTool.IMPORT_QUIZ_FROM_TEXT}
                or self.clarification_question is not None
            ):
                raise ValueError("invalid Quiz tool payload")
        elif self.status is AssistantRunStatus.NEEDS_CLARIFICATION:
            if self.clarification_question is None:
                raise ValueError("NEEDS_CLARIFICATION requires a question")
            if (
                self.selected_tool is not AssistantTool.NEEDS_CLARIFICATION
                or self.answer is not None
                or self.citations
                or self.quiz is not None
            ):
                raise ValueError("clarification cannot contain generated output")
        elif any((self.answer, self.citations, self.quiz, self.clarification_question)):
            raise ValueError("NO_EVIDENCE must not contain generated content")
        return self
