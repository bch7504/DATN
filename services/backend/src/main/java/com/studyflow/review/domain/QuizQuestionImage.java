package com.studyflow.review.domain;

import java.util.UUID;

/** Opaque image identity and accessible text; private storage coordinates are deliberately excluded. */
public record QuizQuestionImage(UUID id, String altText) {}
