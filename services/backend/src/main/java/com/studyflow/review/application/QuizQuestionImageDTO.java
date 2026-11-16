package com.studyflow.review.application;

import java.util.UUID;

/** Args/output: opaque image ID, authenticated Java download URL and accessible alt text; no storage keys. */
public record QuizQuestionImageDTO(UUID id, String url, String altText) {}
