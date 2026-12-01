package com.studyflow.auth.infrastructure;

import com.studyflow.common.exception.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Java-only AI grant gate; reads current app permission, never trusts a client/JWT grant claim. */
@Configuration
public class AiAccessInterceptor implements HandlerInterceptor, WebMvcConfigurer {
    private final JdbcTemplate jdbc;

    /** Args: app-schema JDBC. Input: managed dependency. Output: interceptor; errors: none. */
    public AiAccessInterceptor(JdbcTemplate jdbc) { this.jdbc=jdbc; }

    /** Args: MVC registry. Input: startup configuration. Output: void; register for public API handlers. */
    @Override public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/v1/**");
    }

    /** Args: current request/response/resolved handler. Input: security-authenticated UUID principal.
     * Output: true when unmarked or allowed; no mutations. Checks before argument handling/AI side effects.
     * Errors: 401 invalid session, 403 AI_ACCESS_DISABLED for missing/inactive/non-learner/disabled account;
     * database failures fail closed through standard error handling. Running requests are not cancelled. */
    @Override public boolean preHandle(HttpServletRequest request,HttpServletResponse response,Object handler) {
        if (!(handler instanceof HandlerMethod method) || !method.hasMethodAnnotation(RequiresAiAccess.class)) return true;
        var authentication=SecurityContextHolder.getContext().getAuthentication();
        if (!(authentication instanceof JwtAuthenticationToken jwt)) throw new ApiException(
                HttpStatus.UNAUTHORIZED,"INVALID_SESSION","Phiên đăng nhập không hợp lệ.");
        UUID id;
        try { id=UUID.fromString(jwt.getToken().getSubject()); }
        catch (IllegalArgumentException | NullPointerException error) { throw new ApiException(
                HttpStatus.UNAUTHORIZED,"INVALID_SESSION","Phiên đăng nhập không hợp lệ."); }
        Boolean allowed=jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM app.users WHERE id=? AND status='ACTIVE'
                    AND role IN ('STUDENT','TEACHER') AND ai_enabled=true)
                """,Boolean.class,id);
        if (!Boolean.TRUE.equals(allowed)) throw new ApiException(HttpStatus.FORBIDDEN,"AI_ACCESS_DISABLED",
                "Tài khoản chưa được cấp quyền sử dụng AI. Vui lòng liên hệ quản trị viên.");
        return true;
    }
}
