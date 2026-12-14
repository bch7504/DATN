package com.studyflow.integration.ai;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.databind.annotation.JsonSerialize;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;

/** Aggregate-only internal/public contract. No user identifiers or model content. */
public record AiUsageReport(String requestId, @JsonProperty("from") Instant from, Instant to,
        Instant recordedSince, Totals totals, List<Model> models) {

    /** Args: measured counts, nullable provider USD sum and unknown-response counts.
     * Input: Python ledger aggregates. Output: wire DTO. Errors: checked by validate(). */
    public record Totals(Long requestCount, Long inputTokens, Long outputTokens, Long totalTokens,
            @JsonSerialize(using = UsdSerializer.class) BigDecimal costUsd,
            Long unmeasuredRequests, Long unpricedRequests) {}

    /** Args: configured model and the same accounting fields as totals.
     * Output: per-model aggregate. Errors: checked by validate(). */
    public record Model(String model, Long requestCount, Long inputTokens, Long outputTokens,
            Long totalTokens, @JsonSerialize(using = UsdSerializer.class) BigDecimal costUsd,
            Long unmeasuredRequests, Long unpricedRequests) {}

    /** Keeps fractional USD exact and compatible with the public decimal-string schema. */
    public static final class UsdSerializer extends JsonSerializer<BigDecimal> {
        /** Args: non-null USD amount, JSON writer and serializer context.
         * Output: void; writes a plain decimal string even below one micro-dollar.
         * Errors: IOException from output writer. No rounding or currency conversion. */
        @Override public void serialize(BigDecimal value, JsonGenerator generator,
                SerializerProvider provider) throws IOException {
            generator.writeString(value.toPlainString());
        }
    }

    /** Args: expected trace and days 1/7/30. Input: untrusted Python DTO.
     * Output: this validated report, no side effects. Errors: IllegalArgumentException
     * for missing fields, invalid period, negative/overflowing/inconsistent aggregates. */
    public AiUsageReport validate(String trace, int days) {
        if (!Objects.equals(requestId, trace) || from == null || to == null || totals == null
                || models == null || models.size() > 500 || !to.isAfter(from)
                || !Duration.between(from, to).equals(Duration.ofDays(days))
                || to.isAfter(Instant.now().plusSeconds(60))
                || (recordedSince != null && recordedSince.isAfter(to))) {
            throw new IllegalArgumentException("Invalid AI accounting window");
        }
        check(totals);
        long requests = 0, inputs = 0, outputs = 0, tokens = 0, unmeasured = 0, unpriced = 0;
        BigDecimal cost = BigDecimal.ZERO;
        java.util.Set<String> names = new java.util.HashSet<>();
        for (Model item : models) {
            if (item == null || item.model() == null || item.model().isBlank()
                    || item.model().length() > 200 || !names.add(item.model())
                    || item.requestCount() == null || item.requestCount() == 0) {
                throw new IllegalArgumentException("Invalid AI model aggregate");
            }
            check(new Totals(item.requestCount(), item.inputTokens(), item.outputTokens(),
                    item.totalTokens(), item.costUsd(), item.unmeasuredRequests(), item.unpricedRequests()));
            requests = Math.addExact(requests, item.requestCount());
            inputs = Math.addExact(inputs, item.inputTokens());
            outputs = Math.addExact(outputs, item.outputTokens());
            tokens = Math.addExact(tokens, item.totalTokens());
            unmeasured = Math.addExact(unmeasured, item.unmeasuredRequests());
            unpriced = Math.addExact(unpriced, item.unpricedRequests());
            if (item.costUsd() != null) cost = cost.add(item.costUsd());
        }
        if (requests != totals.requestCount() || inputs != totals.inputTokens()
                || outputs != totals.outputTokens() || tokens != totals.totalTokens()
                || unmeasured != totals.unmeasuredRequests() || unpriced != totals.unpricedRequests()
                || (totals.costUsd() != null && cost.compareTo(totals.costUsd()) != 0)
                || (requests > 0 && recordedSince == null)) {
            throw new IllegalArgumentException("AI accounting totals do not match models");
        }
        return this;
    }

    /** Args: aggregate DTO. Output: void. Errors: IllegalArgumentException for invalid counts/cost. */
    private static void check(Totals item) {
        Long[] counts = {item.requestCount(), item.inputTokens(), item.outputTokens(),
                item.totalTokens(), item.unmeasuredRequests(), item.unpricedRequests()};
        for (Long count : counts) {
            if (count == null || count < 0) throw new IllegalArgumentException("Invalid usage count");
        }
        if (Math.addExact(item.inputTokens(), item.outputTokens()) != item.totalTokens()
                || item.unmeasuredRequests() > item.requestCount()
                || item.unpricedRequests() > item.requestCount()
                || (item.costUsd() != null && item.costUsd().signum() < 0)
                || (item.costUsd() == null && item.unpricedRequests() != item.requestCount())
                || (item.requestCount() > 0 && item.unpricedRequests() == item.requestCount()
                    && item.costUsd() != null)
                || (item.unmeasuredRequests().equals(item.requestCount()) && item.totalTokens() != 0)
                || (item.requestCount() == 0 && item.costUsd() != null && item.costUsd().signum() != 0)) {
            throw new IllegalArgumentException("Inconsistent usage counters");
        }
    }
}
