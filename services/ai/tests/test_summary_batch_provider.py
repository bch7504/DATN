"""Offline provider contract for merging intermediate summaries."""

import json

import httpx
import pytest

from app.clients.openrouter import OpenRouterClient
from app.schemas.grounding import SummaryPart


@pytest.mark.anyio
async def test_merge_serializes_parts_without_fabricating_pdf_evidence() -> None:
    """Only derived part IDs and text enter the merge; output IDs map in the service."""
    calls = []

    def handle(request: httpx.Request) -> httpx.Response:
        """Args: synthetic HTTP request. Returns: synthetic completion. Raises: none."""
        payload = json.loads(request.content)
        calls.append(payload)
        return httpx.Response(
            200,
            json={
                "id": "summary-merge-test",
                "object": "chat.completion",
                "created": 1,
                "model": "synthetic",
                "choices": [
                    {
                        "index": 0,
                        "finish_reason": "stop",
                        "message": {
                            "role": "assistant",
                            "content": json.dumps(
                                {
                                    "answer": "Combined summary",
                                    "citedEvidenceIds": ["batch:1", "batch:2"],
                                }
                            ),
                        },
                    }
                ],
            },
        )

    parts = (
        SummaryPart(part_id="batch:1", text="First summary", source_evidence_ids=("chunk:1",)),
        SummaryPart(part_id="batch:2", text="Second summary", source_evidence_ids=("chunk:2",)),
    )
    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as transport:
        client = OpenRouterClient(
            api_key="synthetic-key",
            base_url="https://provider.invalid/v1",
            chat_model="synthetic",
            embedding_model="synthetic-embedding",
            http_client=transport,
        )
        answer = await client.merge_summaries(instruction="Summarize", parts=parts)
        with pytest.raises(ValueError, match="2..8 unique parts"):
            await client.merge_summaries(instruction="Summarize", parts=parts[:1])
    assert len(calls) == 1
    assert calls[0]["response_format"]["json_schema"]["name"] == "grounded_summary_merge"
    payload = json.loads(calls[0]["messages"][1]["content"])
    assert payload["parts"] == [
        {"part_id": "batch:1", "summary": "First summary"},
        {"part_id": "batch:2", "summary": "Second summary"},
    ]
    assert answer.cited_evidence_ids == ("batch:1", "batch:2")
