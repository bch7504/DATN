package com.studyflow.admin.api;

import com.studyflow.common.api.RequestIdFilter;
import com.studyflow.common.exception.ApiException;
import com.studyflow.integration.ai.AiServiceClient;
import com.studyflow.integration.ai.AiServiceException;
import com.studyflow.integration.ai.AiUsageReport;
import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Admin-only aggregate observability. Never reads Python tables or provider credentials. */
@RestController
@PreAuthorize("hasRole('ADMIN')")
public class AdminAiUsageController {
    private final ObjectProvider<AiServiceClient> clients;

    /** Args: optional configured AI gateway. Output: controller. Errors: none; no network call. */
    public AdminAiUsageController(ObjectProvider<AiServiceClient> clients) { this.clients = clients; }

    /** Args: days default 7 (1/7/30), source default LOCAL or OPENROUTER; Admin and trace.
     * Output: 200 measured token/cost aggregates, no side effects or provider calls.
     * Errors: 401/403 auth, 422 invalid period, 503 disabled/unavailable, 502 invalid AI payload. */
    @GetMapping("/api/v1/admin/ai-usage")
    public AiUsageReport usage(@RequestParam(defaultValue = "7") int days,
            @RequestParam(defaultValue = "LOCAL") String source, HttpServletRequest request) {
        if (days != 1 && days != 7 && days != 30) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_USAGE_PERIOD",
                    "Chọn khoảng thời gian 1, 7 hoặc 30 ngày.");
        }
        if (!"LOCAL".equals(source) && !"OPENROUTER".equals(source)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_USAGE_SOURCE", "Nguồn thống kê không hợp lệ.");
        }
        AiServiceClient client = clients.getIfAvailable();
        if (client == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "AI_USAGE_UNAVAILABLE", "Thống kê sử dụng AI chưa sẵn sàng.");
        Object trace = request.getAttribute(RequestIdFilter.ATTRIBUTE);
        String requestId = trace instanceof String value ? value : UUID.randomUUID().toString();
        try {
            return "LOCAL".equals(source) ? client.usage(days, requestId) : client.usage(days, source, requestId);
        } catch (AiServiceException error) {
            if ("OPENROUTER_HISTORY_NOT_CONFIGURED".equals(error.code())) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "OPENROUTER_HISTORY_NOT_CONFIGURED",
                        "Chưa cấu hình Management API key trên máy chủ để đọc lịch sử OpenRouter.");
            }
            if ("OPENROUTER_HISTORY_UNAVAILABLE".equals(error.code())) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "OPENROUTER_HISTORY_UNAVAILABLE",
                        "Chưa thể đọc lịch sử OpenRouter. Kiểm tra quyền đọc Activity của Management API key.");
            }
            boolean invalid = "AI_INVALID_RESPONSE".equals(error.code());
            throw new ApiException(invalid ? HttpStatus.BAD_GATEWAY : HttpStatus.SERVICE_UNAVAILABLE,
                    invalid ? "AI_PROTOCOL_ERROR" : "AI_USAGE_UNAVAILABLE",
                    "Chưa thể tải thống kê sử dụng AI. Vui lòng thử lại.");
        }
    }
}
