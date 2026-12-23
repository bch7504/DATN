"""Contract tests for authorized retrieval and grounded generation."""

from uuid import UUID, uuid4

import pytest
from pydantic import ValidationError

from app.repositories.models import SourceType
from app.schemas.grounding import (
    AnswerStatus,
    AuthorizedDocument,
    AuthorizedScope,
    GeneratedAnswer,
    GeneratedQuiz,
    GeneratedQuizQuestion,
    ImportedQuizQuestion,
    ImportedQuizResult,
    QuizDifficulty,
    QuizDraftSource,
    QuizGenerationArgs,
    RetrievedEvidence,
    SummaryPart,
)
from app.schemas.orchestration import (
    AssistantRunStatus,
    AssistantTool,
    ConversationRole,
    ConversationTurn,
    IntentDecision,
    SummaryTarget,
    SummaryTargetKind,
)
from app.services.grounded_generation import (
    GroundedAnswerService,
    GroundedQuizService,
    InvalidGenerationOutput,
    _citation_excerpt,
)
from app.services.imported_quiz import ImportedQuizService
from app.services.orchestrator import PersonalAssistantOrchestrator
from app.services.retrieval import RetrievalService


class FakeEmbeddingClient:
    """Deterministic embedding fake that never calls an external provider."""

    def __init__(self, *, dimensions: int = 1024) -> None:
        """Create a fake with a fixed output dimension.

        Args:
            dimensions: Number of values in every returned vector.

        Returns:
            None.

        Raises:
            ValueError: If dimensions is not positive.
        """

        if dimensions < 1:
            raise ValueError("dimensions must be positive")
        self._dimensions = dimensions

    async def embed(self, texts: tuple[str, ...]) -> tuple[tuple[float, ...], ...]:
        """Return one deterministic vector for each non-blank text.

        Args:
            texts: Synthetic text values supplied by the service.

        Returns:
            Fixed vectors matching the configured dimensions.

        Raises:
            ValueError: If input is empty or contains blank text.
        """

        if not texts or any(not text.strip() for text in texts):
            raise ValueError("texts must not be empty or blank")
        vector = tuple(0.1 for _ in range(self._dimensions))
        return tuple(vector for _ in texts)


class FakeChunkRepository:
    """Repository fake that can intentionally return out-of-scope chunks."""

    def __init__(self, evidence: tuple[RetrievedEvidence, ...]) -> None:
        """Store deterministic evidence for later searches.

        Args:
            evidence: Synthetic chunks returned by every search.

        Returns:
            None.

        Raises:
            None.
        """

        self._evidence = evidence

    def search(
        self,
        *,
        query_text: str,
        query_embedding: tuple[float, ...],
        scope: AuthorizedScope,
        limit: int,
    ) -> tuple[RetrievedEvidence, ...]:
        """Return configured evidence while respecting only the result limit.

        Args:
            query_embedding: Synthetic query vector, accepted but not ranked.
            scope: Scope accepted but deliberately not filtered by this fake.
            limit: Maximum number of returned items.

        Returns:
            The first configured evidence items up to the requested limit.

        Raises:
            ValueError: If input vector or scope is unexpectedly empty.
        """

        if not query_text.strip() or not query_embedding or not scope.documents:
            raise ValueError("query text, embedding, and scope are required")
        return self._evidence[:limit]

    def count_for_summary(self, *, scope: AuthorizedScope) -> int:
        """Count configured synthetic rows. Args: scope. Returns: count. Raises: none."""
        return len(self._evidence)

    def collect(
        self, *, scope: AuthorizedScope, limit: int, offset: int = 0
    ) -> tuple[RetrievedEvidence, ...]:
        """Return a synthetic slice. Args: scope, limit, offset. Returns: rows. Raises: none."""
        return self._evidence[offset : offset + limit]

    def summary_page_heads(
        self, *, scope: AuthorizedScope, limit: int
    ) -> tuple[RetrievedEvidence, ...]:
        """Return synthetic previews; RetrievalService still checks authorization."""
        return self._evidence[:limit]


class FakeAnswerClient:
    """Configurable structured answer fake."""

    def __init__(self, result: GeneratedAnswer) -> None:
        """Create an answer fake.

        Args:
            result: Structured result returned when called.

        Returns:
            None.

        Raises:
            None.
        """

        self.result = result
        self.call_count = 0
        self.last_instruction: str | None = None
        self.contextualize_count = 0

    async def contextualize_query(
        self,
        *,
        question: str,
        history: tuple[ConversationTurn, ...],
        current_page_number: int,
    ) -> str:
        """Return a deterministic standalone query from bounded synthetic memory."""
        if not question.strip() or not history or current_page_number < 1:
            raise ValueError("working memory is invalid")
        self.contextualize_count += 1
        return "Isolation trong ACID có ý nghĩa gì?"

    async def generate_answer(
        self,
        *,
        instruction: str,
        evidence: tuple[RetrievedEvidence, ...],
    ) -> GeneratedAnswer:
        """Return the configured answer and count the call.

        Args:
            instruction: Non-blank synthetic instruction.
            evidence: Non-empty synthetic evidence.

        Returns:
            Configured structured answer.

        Raises:
            ValueError: If required input is absent.
        """

        if not instruction.strip() or not evidence:
            raise ValueError("instruction and evidence are required")
        self.call_count += 1
        self.last_instruction = instruction
        return self.result


class FakeQuizClient:
    """Configurable structured quiz fake."""

    def __init__(self, result: GeneratedQuiz) -> None:
        """Create a quiz fake.

        Args:
            result: Structured quiz returned when called.

        Returns:
            None.

        Raises:
            None.
        """

        self.result = result
        self.call_count = 0

    async def generate_quiz(
        self,
        *,
        args: QuizGenerationArgs,
        evidence: tuple[RetrievedEvidence, ...],
    ) -> GeneratedQuiz:
        """Return the configured quiz and count the call.

        Args:
            args: Validated synthetic quiz settings.
            evidence: Non-empty synthetic evidence.

        Returns:
            Configured structured quiz.

        Raises:
            ValueError: If evidence is absent.
        """

        if not evidence or args.question_count < 1:
            raise ValueError("quiz args and evidence are required")
        self.call_count += 1
        return self.result


class FakeImportedQuizClient:
    """Deterministic imported-text Quiz provider fake."""

    def __init__(self, result: ImportedQuizResult) -> None:
        """Create the fake. Args: result. Returns: None. Raises: none."""
        self.result = result
        self.call_count = 0

    async def import_quiz(self, *, source_text: str) -> ImportedQuizResult:
        """Return configured result.

        Args: source_text. Returns: result. Raises: ValueError.
        """
        if not source_text.strip():
            raise ValueError("source text is required")
        self.call_count += 1
        return self.result


class FakeIntentClient:
    """Deterministic structured intent-classification fake."""

    def __init__(self, decision: IntentDecision) -> None:
        """Create an intent fake.

        Args:
            decision: Structured decision returned for every message.

        Returns:
            None.

        Raises:
            None.
        """

        self._decision = decision

    async def classify_intent(self, *, message: str) -> IntentDecision:
        """Return the configured decision for a non-blank message.

        Args:
            message: Synthetic untrusted message.

        Returns:
            Configured intent decision.

        Raises:
            ValueError: If message is blank.
        """

        if not message.strip():
            raise ValueError("message must not be blank")
        return self._decision


def _scope(
    *,
    document_id: UUID,
    owner_id: UUID,
    allowed_pages: tuple[int, ...] | None = None,
) -> AuthorizedScope:
    """Build one synthetic personal-document scope.

    Args:
        document_id: Synthetic document identifier.
        owner_id: Synthetic owner and actor identifier.
        allowed_pages: Optional page allow-list.

    Returns:
        Immutable authorized scope for tests.

    Raises:
        pydantic.ValidationError: If fixture input is invalid.
    """

    return AuthorizedScope(
        actor_id=owner_id,
        documents=(
            AuthorizedDocument(
                document_id=document_id,
                document_version=1,
                owner_id=owner_id,
                source_type=SourceType.PERSONAL_PDF,
                allowed_pages=allowed_pages,
            ),
        ),
    )


def _evidence(
    *,
    document_id: UUID,
    owner_id: UUID,
    evidence_id: str = "chunk:1",
    page_number: int = 2,
    relevance_score: float = 0.9,
) -> RetrievedEvidence:
    """Build one synthetic evidence chunk.

    Args:
        document_id: Synthetic source document identifier.
        owner_id: Synthetic personal-document owner.
        evidence_id: Stable fake identifier exposed to the provider.
        page_number: One-based source page.
        relevance_score: Normalized retrieval score.

    Returns:
        Immutable evidence fixture.

    Raises:
        pydantic.ValidationError: If fixture input is invalid.
    """

    return RetrievedEvidence(
        evidence_id=evidence_id,
        document_id=document_id,
        document_version=1,
        owner_id=owner_id,
        source_type=SourceType.PERSONAL_PDF,
        page_number=page_number,
        chunk_index=0,
        excerpt="ACID gồm tính nguyên tử, nhất quán, cô lập và bền vững.",
        relevance_score=relevance_score,
    )


def _retrieval_service(
    evidence: tuple[RetrievedEvidence, ...],
    *,
    minimum_relevance: float = 0.3,
) -> RetrievalService:
    """Build retrieval with deterministic test doubles.

    Args:
        evidence: Synthetic repository output.
        minimum_relevance: Relevance threshold applied after retrieval.

    Returns:
        Configured retrieval service.

    Raises:
        ValueError: If threshold is invalid.
    """

    return RetrievalService(
        embedding_client=FakeEmbeddingClient(),
        chunk_repository=FakeChunkRepository(evidence),
        minimum_relevance=minimum_relevance,
    )


def _unused_generated_quiz() -> GeneratedQuiz:
    """Build a valid synthetic quiz for branches that must not execute it.

    Args:
        None.

    Returns:
        One valid generated Quiz fixture.

    Raises:
        None.
    """

    return GeneratedQuiz(
        title="Không dùng",
        questions=(
            GeneratedQuizQuestion(
                question="Câu hỏi không dùng",
                options=("A", "B", "C", "D"),
                correct_option_index=0,
                explanation="Giải thích không dùng",
                cited_evidence_ids=("chunk:1",),
            ),
        ),
    )


@pytest.mark.anyio
async def test_answer_returns_no_evidence_without_calling_generator() -> None:
    """Confirm missing evidence prevents an LLM generation call."""

    owner_id = uuid4()
    document_id = uuid4()
    answer_client = FakeAnswerClient(
        GeneratedAnswer(answer="Không được gọi", cited_evidence_ids=("chunk:1",))
    )
    service = GroundedAnswerService(
        retrieval_service=_retrieval_service(()),
        generation_client=answer_client,
    )

    result = await service.answer(
        instruction="ACID là gì?",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )

    assert result.status is AnswerStatus.NO_EVIDENCE
    assert result.answer is None
    assert result.citations == ()
    assert answer_client.call_count == 0


@pytest.mark.anyio
async def test_retrieval_post_filter_blocks_wrong_owner_and_disallowed_page() -> None:
    """Confirm defense-in-depth removes repository leakage before generation."""

    owner_id = uuid4()
    document_id = uuid4()
    evidence = (
        _evidence(document_id=document_id, owner_id=uuid4(), evidence_id="wrong-owner"),
        _evidence(
            document_id=document_id,
            owner_id=owner_id,
            evidence_id="wrong-page",
            page_number=8,
        ),
        _evidence(
            document_id=document_id,
            owner_id=owner_id,
            evidence_id="allowed",
            page_number=2,
        ),
    )
    service = _retrieval_service(evidence)

    result = await service.retrieve(
        query="ACID",
        scope=_scope(document_id=document_id, owner_id=owner_id, allowed_pages=(2,)),
    )

    assert tuple(item.evidence_id for item in result) == ("allowed",)


def test_long_citation_ends_at_sentence_or_word_boundary() -> None:
    """Shared citation creation must avoid clipping the last source word."""
    source = "Cổng logic xử lý tín hiệu đầu vào. " * 60
    excerpt = _citation_excerpt(source)
    assert len(excerpt) <= 1200
    assert excerpt.endswith(". …")
    assert excerpt[:-2] in source


@pytest.mark.anyio
async def test_answer_builds_citation_only_from_authorized_evidence() -> None:
    """Confirm provider text cannot invent citation metadata."""

    owner_id = uuid4()
    document_id = uuid4()
    evidence = _evidence(document_id=document_id, owner_id=owner_id)
    answer_client = FakeAnswerClient(
        GeneratedAnswer(
            answer="ACID có bốn thuộc tính chính.",
            cited_evidence_ids=(evidence.evidence_id,),
        )
    )
    service = GroundedAnswerService(
        retrieval_service=_retrieval_service((evidence,)),
        generation_client=answer_client,
    )

    result = await service.answer(
        instruction="ACID là gì?",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )

    assert result.status is AnswerStatus.ANSWERED
    assert result.citations[0].document_id == document_id
    assert result.citations[0].page_number == 2
    assert result.citations[0].excerpt == evidence.excerpt


@pytest.mark.anyio
async def test_answer_rewrites_follow_up_with_short_term_working_memory() -> None:
    """Bounded history resolves references but grounded evidence still supplies all facts."""

    owner_id = uuid4()
    document_id = uuid4()
    evidence = _evidence(document_id=document_id, owner_id=owner_id)
    answer_client = FakeAnswerClient(
        GeneratedAnswer(
            answer="Isolation kiểm soát ảnh hưởng giữa các giao dịch đồng thời.",
            cited_evidence_ids=(evidence.evidence_id,),
        )
    )
    service = GroundedAnswerService(
        retrieval_service=_retrieval_service((evidence,)),
        generation_client=answer_client,
    )
    scope = AuthorizedScope(
        actor_id=owner_id,
        documents=(
            AuthorizedDocument(
                document_id=document_id,
                document_version=1,
                owner_id=owner_id,
                source_type=SourceType.PERSONAL_PDF,
            ),
        ),
        current_document_id=document_id,
        current_page_number=2,
    )
    history = (
        ConversationTurn(role=ConversationRole.USER, content="Isolation là gì?"),
        ConversationTurn(
            role=ConversationRole.ASSISTANT,
            content="Isolation là một thuộc tính của ACID.",
        ),
    )

    result = await service.answer(
        instruction="Nó có ý nghĩa gì?",
        scope=scope,
        history=history,
    )

    assert result.status is AnswerStatus.ANSWERED
    assert answer_client.contextualize_count == 1
    assert answer_client.last_instruction == "Isolation trong ACID có ý nghĩa gì?"


@pytest.mark.anyio
async def test_answer_rejects_provider_citation_outside_evidence() -> None:
    """Confirm unknown provider evidence identifiers fail closed."""

    owner_id = uuid4()
    document_id = uuid4()
    evidence = _evidence(document_id=document_id, owner_id=owner_id)
    service = GroundedAnswerService(
        retrieval_service=_retrieval_service((evidence,)),
        generation_client=FakeAnswerClient(
            GeneratedAnswer(answer="Nội dung giả", cited_evidence_ids=("chunk:outside",))
        ),
    )

    with pytest.raises(RuntimeError, match="outside the retrieved scope"):
        await service.answer(
            instruction="Câu hỏi",
            scope=_scope(document_id=document_id, owner_id=owner_id),
        )


@pytest.mark.anyio
async def test_quiz_has_four_options_one_answer_and_grounded_citation() -> None:
    """Confirm a valid MCQ_SINGLE draft preserves the fixed schema."""

    owner_id = uuid4()
    document_id = uuid4()
    evidence = _evidence(document_id=document_id, owner_id=owner_id)
    generated_question = GeneratedQuizQuestion(
        question="Thuộc tính nào bảo đảm giao dịch là toàn bộ hoặc không gì cả?",
        options=("Atomicity", "Consistency", "Isolation", "Durability"),
        correct_option_index=0,
        explanation="Atomicity bảo đảm giao dịch được thực hiện toàn bộ hoặc hoàn tác.",
        cited_evidence_ids=(evidence.evidence_id,),
    )
    service = GroundedQuizService(
        retrieval_service=_retrieval_service((evidence,)),
        generation_client=FakeQuizClient(
            GeneratedQuiz(title="Ôn tập ACID", questions=(generated_question,))
        ),
    )

    result = await service.generate(
        instruction="Tạo câu hỏi về ACID",
        args=QuizGenerationArgs(question_count=1, difficulty=QuizDifficulty.MEDIUM),
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )

    assert result is not None
    assert result.quiz_type == "MCQ_SINGLE"
    assert len(result.questions[0].options) == 4
    assert result.questions[0].correct_option_index == 0
    assert result.questions[0].citations[0].page_number == 2
    assert result.questions[0].image is None


@pytest.mark.parametrize("field", ("question", "option", "explanation", "image_alt_text"))
@pytest.mark.parametrize(
    "visual",
    (
        "![new image](https://images.invalid/generated.png)",
        '<img src="https://images.invalid/new.png">',
        '<svg viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>',
        "data:image/png;base64,c3ludGhldGlj",
        "```mermaid\ngraph LR; A-->B;\n```",
        "~~~graphviz\ndigraph {a -> b}\n~~~",
        r"\begin{tikzpicture}\draw (0,0) -- (1,1);\end{tikzpicture}",
    ),
)
def test_pdf_quiz_rejects_inline_media_and_generated_diagrams(field: str, visual: str) -> None:
    """Args: text field and synthetic visual. Output: rejection; errors: assertion failure."""
    payload = GeneratedQuizQuestion(
        question="Cổng nào có trong tài liệu?",
        options=("AND", "OR", "XOR", "NOT"),
        correct_option_index=0,
        explanation="Theo sơ đồ nguồn.",
        cited_evidence_ids=("visual-1",),
        image_evidence_id="visual-1",
        image_alt_text="Sơ đồ nguồn",
    ).model_dump(by_alias=False)
    if field == "option":
        payload["options"] = (visual, "OR", "XOR", "NOT")
    else:
        payload[field] = visual

    with pytest.raises(ValidationError, match="existing PDF visuals"):
        GeneratedQuizQuestion.model_validate(payload)


@pytest.mark.parametrize("field", ("imageUrl", "imageBase64", "svg", "image"))
def test_pdf_quiz_cannot_supply_a_new_image_payload(field: str) -> None:
    """Args: unsupported media field. Output: schema rejection; errors: assertion failure."""
    with pytest.raises(ValidationError, match="Extra inputs are not permitted"):
        GeneratedQuizQuestion.model_validate(
            {
                "question": "Cổng nào có trong tài liệu?",
                "options": ["AND", "OR", "XOR", "NOT"],
                "correctOptionIndex": 0,
                "explanation": "Theo tài liệu.",
                "citedEvidenceIds": ["visual-1"],
                field: "https://images.invalid/generated.png",
            }
        )


@pytest.mark.anyio
async def test_quiz_maps_visual_evidence_to_trusted_full_page_image() -> None:
    """A provider may select a visual only by an authorized evidence identifier."""

    owner_id = uuid4()
    document_id = uuid4()
    evidence = _evidence(document_id=document_id, owner_id=owner_id).model_copy(
        update={"excerpt": "[Sơ đồ/Hình ảnh trang 2]: Mạch gồm hai cổng AND."}
    )
    generated_question = GeneratedQuizQuestion(
        question="Sơ đồ dùng cổng logic nào?",
        options=("AND", "OR", "NOT", "XOR"),
        correct_option_index=0,
        explanation="Chú thích hình xác định hai cổng AND.",
        cited_evidence_ids=(evidence.evidence_id,),
        image_evidence_id=evidence.evidence_id,
        image_alt_text="Sơ đồ hai cổng AND trên trang 2",
    )
    service = GroundedQuizService(
        retrieval_service=_retrieval_service((evidence,)),
        generation_client=FakeQuizClient(
            GeneratedQuiz(title="Ôn tập sơ đồ", questions=(generated_question,))
        ),
    )

    result = await service.generate(
        instruction="Tạo một câu hỏi dùng sơ đồ",
        args=QuizGenerationArgs(question_count=1, difficulty=QuizDifficulty.MEDIUM),
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )

    assert result is not None
    image = result.questions[0].image
    assert image is not None
    assert image.document_id == document_id
    assert image.page_number == 2
    assert image.bbox.model_dump() == {
        "x": 0.0,
        "y": 0.0,
        "width": 1.0,
        "height": 1.0,
    }


@pytest.mark.anyio
async def test_quiz_rejects_image_reference_for_non_visual_evidence() -> None:
    """Text-only evidence cannot be turned into an image artifact by the model."""

    owner_id = uuid4()
    document_id = uuid4()
    evidence = _evidence(document_id=document_id, owner_id=owner_id)
    question = GeneratedQuizQuestion(
        question="Nội dung nào đúng?",
        options=("A", "B", "C", "D"),
        correct_option_index=0,
        explanation="Theo nội dung văn bản.",
        cited_evidence_ids=(evidence.evidence_id,),
        image_evidence_id=evidence.evidence_id,
        image_alt_text="Ảnh không có thật",
    )
    service = GroundedQuizService(
        retrieval_service=_retrieval_service((evidence,)),
        generation_client=FakeQuizClient(GeneratedQuiz(title="Quiz", questions=(question,))),
    )

    with pytest.raises(RuntimeError, match="without a visual caption"):
        await service.generate(
            instruction="Tạo một câu",
            args=QuizGenerationArgs(question_count=1, difficulty=QuizDifficulty.EASY),
            scope=_scope(document_id=document_id, owner_id=owner_id),
        )


def test_quiz_question_rejects_duplicate_options() -> None:
    """Confirm the structured provider schema rejects ambiguous choices."""

    with pytest.raises(ValidationError, match="must be distinct"):
        GeneratedQuizQuestion(
            question="Câu hỏi",
            options=("A", "A", "C", "D"),
            correct_option_index=0,
            explanation="Giải thích",
            cited_evidence_ids=("chunk:1",),
        )


@pytest.mark.anyio
async def test_model_abstention_survives_relevant_but_insufficient_chunks() -> None:
    """High similarity alone cannot force the provider to fabricate an answer or Quiz."""
    owner_id, document_id = uuid4(), uuid4()
    evidence = _evidence(document_id=document_id, owner_id=owner_id)
    retrieval = _retrieval_service((evidence,))
    scope = _scope(document_id=document_id, owner_id=owner_id)
    answer_service = GroundedAnswerService(
        retrieval_service=retrieval,
        generation_client=FakeAnswerClient(GeneratedAnswer(answer=None, cited_evidence_ids=())),
    )
    assert (
        await answer_service.answer(instruction="Unsupported claim?", scope=scope)
    ).status is AnswerStatus.NO_EVIDENCE
    quiz_service = GroundedQuizService(
        retrieval_service=retrieval,
        generation_client=FakeQuizClient(GeneratedQuiz(title="NO_EVIDENCE", questions=())),
    )
    assert (
        await quiz_service.generate(
            instruction="Unsupported topic",
            scope=scope,
            args=QuizGenerationArgs(question_count=10, difficulty=QuizDifficulty.HARD),
        )
        is None
    )


class BatchSummaryClient(FakeAnswerClient):
    """Synthetic provider recording batch and merge calls without network access."""

    def __init__(self, *, fail_merge: bool = False, abstain_batch: int | None = None) -> None:
        """Args: fail_merge, abstain_batch. Returns: None. Raises: none."""
        super().__init__(GeneratedAnswer(answer=None))
        self.fail_merge = fail_merge
        self.abstain_batch = abstain_batch
        self.batches: list[tuple[str, ...]] = []
        self.merge_sizes: list[int] = []

    async def generate_answer(
        self, *, instruction: str, evidence: tuple[RetrievedEvidence, ...]
    ) -> GeneratedAnswer:
        """Args: instruction, synthetic evidence. Returns: fake answer. Raises: none."""
        ids = tuple(item.evidence_id for item in evidence)
        self.batches.append(ids)
        self.call_count += 1
        if self.abstain_batch == len(self.batches):
            return GeneratedAnswer(answer=None)
        return GeneratedAnswer(answer="Batch summary", cited_evidence_ids=ids)

    async def merge_summaries(
        self, *, instruction: str, parts: tuple[SummaryPart, ...]
    ) -> GeneratedAnswer:
        """Args: instruction, synthetic parts. Returns: fake merge. Raises: none."""
        self.merge_sizes.append(len(parts))
        ids = tuple(part.part_id for part in parts)
        return GeneratedAnswer(
            answer="Merged summary",
            cited_evidence_ids=("unknown-part",) if self.fail_merge else ids,
        )


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("count", "batch_sizes", "merge_sizes"),
    [
        (1, [1], []),
        (50, [50], []),
        (51, [50, 1], [2]),
        (120, [50, 50, 20], [3]),
        (401, [50] * 8 + [1], [8, 2]),
    ],
)
async def test_summary_batches_cover_scope(
    count: int, batch_sizes: list[int], merge_sizes: list[int]
) -> None:
    """All selected chunks reach exactly one batch; all merges retain original citations."""
    owner_id, document_id = uuid4(), uuid4()
    evidence = tuple(
        _evidence(
            document_id=document_id,
            owner_id=owner_id,
            evidence_id=f"chunk:{number}",
            page_number=number + 1,
        )
        for number in range(count)
    )
    client = BatchSummaryClient()
    service = GroundedAnswerService(
        retrieval_service=_retrieval_service(evidence), generation_client=client
    )
    result = await service.summarize(
        instruction="Summarize everything",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )
    assert result.status is AnswerStatus.ANSWERED
    assert [len(batch) for batch in client.batches] == batch_sizes
    assert tuple(item for batch in client.batches for item in batch) == tuple(
        item.evidence_id for item in evidence
    )
    assert client.merge_sizes == merge_sizes
    assert len(result.citations) == count
    assert {citation.page_number for citation in result.citations} == set(range(1, count + 1))
    assert all(citation.document_id == document_id for citation in result.citations)


@pytest.mark.anyio
async def test_summary_missing_batch_never_returns_partial_answer() -> None:
    """Fail closed if a later batch abstains instead of claiming full scope coverage."""
    owner_id, document_id = uuid4(), uuid4()
    evidence = tuple(
        _evidence(
            document_id=document_id, owner_id=owner_id, evidence_id=f"chunk:{n}", page_number=n + 1
        )
        for n in range(51)
    )
    client = BatchSummaryClient(abstain_batch=2)
    result = await GroundedAnswerService(
        retrieval_service=_retrieval_service(evidence), generation_client=client
    ).summarize(
        instruction="Summarize all pages",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )
    assert result.status is AnswerStatus.NO_EVIDENCE
    assert not result.citations
    assert not client.merge_sizes


@pytest.mark.anyio
async def test_summary_rejects_unknown_merge_part() -> None:
    """A merge must not introduce a fictitious source or omit any part."""
    owner_id, document_id = uuid4(), uuid4()
    evidence = tuple(
        _evidence(
            document_id=document_id, owner_id=owner_id, evidence_id=f"chunk:{n}", page_number=n + 1
        )
        for n in range(51)
    )
    with pytest.raises(InvalidGenerationOutput, match="did not cite all supplied parts"):
        await GroundedAnswerService(
            retrieval_service=_retrieval_service(evidence),
            generation_client=BatchSummaryClient(fail_merge=True),
        ).summarize(
            instruction="Summarize all pages",
            scope=_scope(document_id=document_id, owner_id=owner_id),
        )


@pytest.mark.anyio
async def test_summary_empty_or_unauthorized_scope_never_calls_llm() -> None:
    """Return no evidence for an empty scope; reject unexpected unauthorized repository rows."""
    owner_id, document_id = uuid4(), uuid4()
    scope = _scope(document_id=document_id, owner_id=owner_id)
    client = BatchSummaryClient()
    result = await GroundedAnswerService(
        retrieval_service=_retrieval_service(()),
        generation_client=client,
    ).summarize(instruction="Summarize", scope=scope)
    assert result.status is AnswerStatus.NO_EVIDENCE
    assert not client.batches
    foreign = _evidence(document_id=uuid4(), owner_id=owner_id)
    with pytest.raises(ValueError, match="invalid or duplicate evidence"):
        await GroundedAnswerService(
            retrieval_service=_retrieval_service((foreign,)),
            generation_client=client,
        ).summarize(instruction="Summarize", scope=scope)
    assert not client.batches


@pytest.mark.anyio
async def test_orchestrator_routes_summary_to_grounded_answer_tool() -> None:
    """Confirm one agent selects the summary tool without expanding scope."""

    owner_id = uuid4()
    document_id = uuid4()
    evidence = _evidence(document_id=document_id, owner_id=owner_id)
    retrieval_service = _retrieval_service((evidence,))
    orchestrator = PersonalAssistantOrchestrator(
        intent_client=FakeIntentClient(
            IntentDecision(
                selected_tool=AssistantTool.SUMMARIZE_DOCUMENT,
                confidence=0.95,
                summary_args=SummaryTarget(kind=SummaryTargetKind.ALL_SELECTED),
            )
        ),
        answer_service=GroundedAnswerService(
            retrieval_service=retrieval_service,
            generation_client=FakeAnswerClient(
                GeneratedAnswer(
                    answer="Tài liệu trình bày bốn thuộc tính ACID.",
                    cited_evidence_ids=(evidence.evidence_id,),
                )
            ),
        ),
        quiz_service=GroundedQuizService(
            retrieval_service=retrieval_service,
            generation_client=FakeQuizClient(_unused_generated_quiz()),
        ),
    )

    result = await orchestrator.run(
        message="Tóm tắt tài liệu này",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )

    assert result.selected_tool is AssistantTool.SUMMARIZE_DOCUMENT
    assert result.status is AssistantRunStatus.SUMMARIZED
    assert result.citations[0].document_id == document_id


@pytest.mark.anyio
async def test_summary_target_narrows_before_collecting_batches() -> None:
    """Five selected PDFs may exceed 50 chunks while the requested chapter fits."""
    owner = uuid4()
    documents = tuple(
        AuthorizedDocument(
            document_id=uuid4(),
            document_version=1,
            owner_id=owner,
            source_type=SourceType.PERSONAL_PDF,
            display_name=f"Chương {n}",
            page_count=20,
        )
        for n in range(1, 6)
    )
    evidence = tuple(
        _evidence(
            document_id=doc.document_id,
            owner_id=owner,
            evidence_id=f"chunk:{doc.document_id}:{index}",
            page_number=index + 1,
        )
        for doc in documents
        for index in range(20)
    )

    class ScopedRepository(FakeChunkRepository):
        """Synthetic repository respecting the authorized document subset."""

        def count_for_summary(self, *, scope: AuthorizedScope) -> int:
            """Count the authorized subset. Args: scope. Returns: count. Raises: none."""
            selected = tuple(doc.document_id for doc in scope.documents)
            return sum(item.document_id in selected for item in evidence)

        def collect(
            self, *, scope: AuthorizedScope, limit: int, offset: int = 0
        ) -> tuple[RetrievedEvidence, ...]:
            """Return scope slice. Args: scope, limit, offset. Returns: rows. Raises: none."""
            self.selected = tuple(doc.document_id for doc in scope.documents)
            return tuple(item for item in evidence if item.document_id in self.selected)[
                offset : offset + limit
            ]

    repo = ScopedRepository(evidence)
    retrieval = RetrievalService(embedding_client=FakeEmbeddingClient(), chunk_repository=repo)
    client = FakeAnswerClient(
        GeneratedAnswer(answer="Tóm tắt chương 1", cited_evidence_ids=(evidence[0].evidence_id,))
    )
    orchestrator = PersonalAssistantOrchestrator(
        intent_client=FakeIntentClient(
            IntentDecision(
                selected_tool=AssistantTool.SUMMARIZE_DOCUMENT,
                confidence=0.99,
                summary_args=SummaryTarget(kind=SummaryTargetKind.CHAPTER, chapter_number=1),
            )
        ),
        answer_service=GroundedAnswerService(retrieval_service=retrieval, generation_client=client),
        quiz_service=GroundedQuizService(
            retrieval_service=retrieval, generation_client=FakeQuizClient(_unused_generated_quiz())
        ),
    )
    scope = AuthorizedScope(actor_id=owner, documents=documents)
    result = await orchestrator.run(message="Tóm tắt chương 1", scope=scope)
    assert result.status is AssistantRunStatus.SUMMARIZED
    assert repo.selected == (documents[0].document_id,)
    assert result.citations[0].document_id == documents[0].document_id
    assert client.call_count == 1


@pytest.mark.anyio
async def test_orchestrator_low_confidence_requires_clarification() -> None:
    """Confirm uncertain intent never executes a document or Quiz tool."""

    owner_id = uuid4()
    document_id = uuid4()
    retrieval_service = _retrieval_service(())
    orchestrator = PersonalAssistantOrchestrator(
        intent_client=FakeIntentClient(
            IntentDecision(selected_tool=AssistantTool.ASK_DOCUMENT, confidence=0.2)
        ),
        answer_service=GroundedAnswerService(
            retrieval_service=retrieval_service,
            generation_client=FakeAnswerClient(
                GeneratedAnswer(answer="Không dùng", cited_evidence_ids=("chunk:1",))
            ),
        ),
        quiz_service=GroundedQuizService(
            retrieval_service=retrieval_service,
            generation_client=FakeQuizClient(_unused_generated_quiz()),
        ),
    )

    result = await orchestrator.run(
        message="Làm cái này giúp tôi",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )

    assert result.selected_tool is AssistantTool.NEEDS_CLARIFICATION
    assert result.status is AssistantRunStatus.NEEDS_CLARIFICATION
    assert result.clarification_question is not None


@pytest.mark.anyio
async def test_orchestrator_rejects_course_material_in_personal_scope() -> None:
    """Confirm the Personal Assistant cannot consume Teacher course material."""

    actor_id = uuid4()
    scope = AuthorizedScope(
        actor_id=actor_id,
        documents=(
            AuthorizedDocument(
                document_id=uuid4(),
                document_version=1,
                source_type=SourceType.COURSE_MATERIAL_PDF,
            ),
        ),
    )
    retrieval_service = _retrieval_service(())
    orchestrator = PersonalAssistantOrchestrator(
        intent_client=FakeIntentClient(
            IntentDecision(selected_tool=AssistantTool.ASK_DOCUMENT, confidence=0.9)
        ),
        answer_service=GroundedAnswerService(
            retrieval_service=retrieval_service,
            generation_client=FakeAnswerClient(
                GeneratedAnswer(answer="Không dùng", cited_evidence_ids=("chunk:1",))
            ),
        ),
        quiz_service=GroundedQuizService(
            retrieval_service=retrieval_service,
            generation_client=FakeQuizClient(_unused_generated_quiz()),
        ),
    )

    with pytest.raises(ValueError, match="actor-owned Personal PDFs"):
        await orchestrator.run(message="Hỏi nội dung", scope=scope)


@pytest.mark.anyio
@pytest.mark.parametrize("has_args", [True, False])
async def test_personal_quiz_tool_runs_only_with_complete_structured_args(has_args: bool) -> None:
    """Quiz intent either returns a grounded draft or requests the missing options."""
    owner_id, document_id = uuid4(), uuid4()
    retrieval = _retrieval_service((_evidence(document_id=document_id, owner_id=owner_id),))
    quiz_client = FakeQuizClient(_unused_generated_quiz())
    orchestrator = PersonalAssistantOrchestrator(
        intent_client=FakeIntentClient(
            IntentDecision(
                selected_tool=AssistantTool.GENERATE_QUIZ,
                confidence=0.99,
                quiz_args=QuizGenerationArgs(question_count=1, difficulty=QuizDifficulty.EASY)
                if has_args
                else None,
            )
        ),
        answer_service=GroundedAnswerService(
            retrieval_service=retrieval,
            generation_client=FakeAnswerClient(GeneratedAnswer(answer=None)),
        ),
        quiz_service=GroundedQuizService(
            retrieval_service=retrieval, generation_client=quiz_client
        ),
    )
    result = await orchestrator.run(
        message="Create a Quiz from my selected document",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )
    assert result.status is (
        AssistantRunStatus.QUIZ_CREATED if has_args else AssistantRunStatus.NEEDS_CLARIFICATION
    )
    assert quiz_client.call_count == (1 if has_args else 0)
    if has_args:
        assert result.quiz is not None
        assert result.quiz.questions[0].citations[0].document_id == document_id


@pytest.mark.anyio
async def test_orchestrator_imports_student_text_without_pdf_citations() -> None:
    """The fourth tool creates an explicitly ungrounded review draft and never invents citation."""

    owner_id, document_id = uuid4(), uuid4()
    imported_client = FakeImportedQuizClient(
        ImportedQuizResult(
            title="Đề nhập thủ công",
            questions=(
                ImportedQuizQuestion(
                    question="Giá trị của $2+2$ là bao nhiêu?",
                    options=("3", "4", "5", "6"),
                    correct_option_index=1,
                    explanation="Đáp án được ghi rõ trong văn bản nhập là 4.",
                ),
            ),
        )
    )
    retrieval = _retrieval_service(())
    orchestrator = PersonalAssistantOrchestrator(
        intent_client=FakeIntentClient(
            IntentDecision(
                selected_tool=AssistantTool.IMPORT_QUIZ_FROM_TEXT,
                confidence=0.99,
            )
        ),
        answer_service=GroundedAnswerService(
            retrieval_service=retrieval,
            generation_client=FakeAnswerClient(GeneratedAnswer(answer=None)),
        ),
        quiz_service=GroundedQuizService(
            retrieval_service=retrieval,
            generation_client=FakeQuizClient(_unused_generated_quiz()),
        ),
        import_service=ImportedQuizService(client=imported_client),
    )

    result = await orchestrator.run(
        message="Nhập câu hỏi: 2+2? A.3 B.4 C.5 D.6. Đáp án B.",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )

    assert result.status is AssistantRunStatus.QUIZ_CREATED
    assert result.selected_tool is AssistantTool.IMPORT_QUIZ_FROM_TEXT
    assert result.quiz is not None
    assert result.quiz.source_type is QuizDraftSource.IMPORTED_TEXT
    assert result.quiz.questions[0].citations == ()
    assert imported_client.call_count == 1


@pytest.mark.anyio
async def test_imported_quiz_missing_answer_requests_clarification() -> None:
    """Incomplete pasted questions ask the Student again instead of guessing an answer."""

    owner_id, document_id = uuid4(), uuid4()
    imported_client = FakeImportedQuizClient(
        ImportedQuizResult(clarification_question="Bạn hãy bổ sung đáp án đúng cho câu hỏi đã dán.")
    )
    retrieval = _retrieval_service(())
    orchestrator = PersonalAssistantOrchestrator(
        intent_client=FakeIntentClient(
            IntentDecision(
                selected_tool=AssistantTool.IMPORT_QUIZ_FROM_TEXT,
                confidence=0.99,
            )
        ),
        answer_service=GroundedAnswerService(
            retrieval_service=retrieval,
            generation_client=FakeAnswerClient(GeneratedAnswer(answer=None)),
        ),
        quiz_service=GroundedQuizService(
            retrieval_service=retrieval,
            generation_client=FakeQuizClient(_unused_generated_quiz()),
        ),
        import_service=ImportedQuizService(client=imported_client),
    )

    result = await orchestrator.run(
        message="Nhập câu hỏi: 2+2? A.3 B.4 C.5 D.6.",
        scope=_scope(document_id=document_id, owner_id=owner_id),
    )

    assert result.status is AssistantRunStatus.NEEDS_CLARIFICATION
    assert result.selected_tool is AssistantTool.NEEDS_CLARIFICATION
    assert result.clarification_question is not None
