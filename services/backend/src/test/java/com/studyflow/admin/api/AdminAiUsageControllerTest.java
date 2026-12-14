package com.studyflow.admin.api;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.studyflow.auth.application.port.UserAccountStore;
import com.studyflow.auth.infrastructure.RestAccessDeniedHandler;
import com.studyflow.auth.infrastructure.RestAuthenticationEntryPoint;
import com.studyflow.auth.infrastructure.SecurityConfig;
import com.studyflow.auth.infrastructure.SecurityErrorResponder;
import com.studyflow.integration.ai.AiServiceClient;
import com.studyflow.integration.ai.AiServiceException;
import com.studyflow.integration.ai.AiUsageReport;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** Synthetic public contract and actual Spring RBAC checks, never calls a model. */
@WebMvcTest(AdminAiUsageController.class)
@Import({SecurityConfig.class, RestAuthenticationEntryPoint.class,
        RestAccessDeniedHandler.class, SecurityErrorResponder.class})
@TestPropertySource(properties = "studyflow.auth.jwt-secret=01234567890123456789012345678901")
class AdminAiUsageControllerTest {
    @Autowired private MockMvc mvc;
    @MockBean private UserAccountStore accounts;
    @MockBean private AiServiceClient ai;
    @MockBean private org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    void adminReceivesActualDecimalCostAndNullableCollectionStart() throws Exception {
        when(ai.usage(eq(7), anyString())).thenAnswer(call -> new AiUsageReport(
                call.getArgument(1), Instant.parse("2026-01-01T00:00:00Z"),
                Instant.parse("2026-01-08T00:00:00Z"), null,
                new AiUsageReport.Totals(0L, 0L, 0L, 0L, BigDecimal.ZERO, 0L, 0L), List.of()));
        mvc.perform(get("/api/v1/admin/ai-usage")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totals.requestCount").value(0))
                .andExpect(jsonPath("$.totals.costUsd").value("0"))
                .andExpect(jsonPath("$.models").isArray());
    }

    @Test
    void anonymousStudentAndTeacherCannotReadAccounting() throws Exception {
        mvc.perform(get("/api/v1/admin/ai-usage")).andExpect(status().isUnauthorized());
        for (String role : List.of("ROLE_STUDENT", "ROLE_TEACHER")) {
            mvc.perform(get("/api/v1/admin/ai-usage")
                    .with(jwt().authorities(new SimpleGrantedAuthority(role))))
                    .andExpect(status().isForbidden());
        }
        verifyNoInteractions(ai);
    }

    @Test
    void invalidPeriodNeverCallsPython() throws Exception {
        mvc.perform(get("/api/v1/admin/ai-usage?days=2")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("INVALID_USAGE_PERIOD"));
        verifyNoInteractions(ai);
    }

    @Test
    void invalidSourceIsRejectedAndHistorySetupFailureIsVisible() throws Exception {
        mvc.perform(get("/api/v1/admin/ai-usage?source=OTHER")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isUnprocessableEntity());
        when(ai.usage(eq(30), eq("OPENROUTER"), anyString())).thenThrow(new AiServiceException(
                503, "OPENROUTER_HISTORY_NOT_CONFIGURED", "safe", "trace", null));
        mvc.perform(get("/api/v1/admin/ai-usage?days=30&source=OPENROUTER")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("OPENROUTER_HISTORY_NOT_CONFIGURED"));
    }

    @Test
    void tinyRealCostsSerializeAsPlainDecimalStrings() throws Exception {
        when(ai.usage(eq(7), anyString())).thenAnswer(call -> new AiUsageReport(
                call.getArgument(1), Instant.parse("2026-01-01T00:00:00Z"),
                Instant.parse("2026-01-08T00:00:00Z"), Instant.parse("2026-01-01T00:00:00Z"),
                new AiUsageReport.Totals(1L, 6L, 0L, 6L, new BigDecimal("7.8E-7"), 0L, 0L), List.of()));
        mvc.perform(get("/api/v1/admin/ai-usage")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totals.costUsd").value("0.00000078"));
    }

    @Test
    void unavailableAndProtocolFailuresAreExplicit() throws Exception {
        when(ai.usage(eq(7), anyString())).thenThrow(new AiServiceException(
                503, "USAGE_STORAGE_UNAVAILABLE", "safe", "trace", null));
        mvc.perform(get("/api/v1/admin/ai-usage")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("AI_USAGE_UNAVAILABLE"));
        when(ai.usage(eq(7), anyString())).thenThrow(new AiServiceException(
                502, "AI_INVALID_RESPONSE", "safe", "trace", null));
        mvc.perform(get("/api/v1/admin/ai-usage")
                .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.code").value("AI_PROTOCOL_ERROR"));
    }
}
