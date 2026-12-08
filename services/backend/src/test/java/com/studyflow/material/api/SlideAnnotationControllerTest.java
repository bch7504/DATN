package com.studyflow.material.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.studyflow.common.api.GlobalExceptionHandler;
import com.studyflow.common.exception.ValidationException;
import com.studyflow.material.application.SlideAnnotationService;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Public HTTP schemas tested with a synthetic JWT and mocked application service. */
class SlideAnnotationControllerTest {
    private final UUID student = UUID.randomUUID(), document = UUID.randomUUID();
    private final SlideAnnotationService annotations = mock(SlideAnnotationService.class);

    /** No args; creates standalone MVC with a fixed synthetic Student identity. */
    private MockMvc mvc() {
        var resolver = new HandlerMethodArgumentResolver() {
            /** Args: parameter. Output: true only for JWT. Errors: none. */
            @Override public boolean supportsParameter(MethodParameter parameter) { return parameter.getParameterType() == Jwt.class; }
            /** Args: MVC context. Output: synthetic JWT, never a caller-supplied owner. Errors: none. */
            @Override public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer container,
                    NativeWebRequest request, WebDataBinderFactory binder) {
                return Jwt.withTokenValue("synthetic").header("alg", "none").subject(student.toString()).build();
            }
        };
        return MockMvcBuilders.standaloneSetup(new SlideAnnotationController(annotations))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setMessageConverters(new MappingJackson2HttpMessageConverter(new ObjectMapper().registerModule(new JavaTimeModule())))
                .setCustomArgumentResolvers(resolver).build();
    }

    /** No args; GET and valid PUT preserve owner/version/page/revision/marks JSON schema. */
    @Test void publicReadAndSaveSchemas() throws Exception {
        var response = new PageAnnotations(document, 1, 2, 0, List.of(), null);
        when(annotations.read(student, document, 2)).thenReturn(response);
        when(annotations.save(eq(student), eq(document), eq(2), any())).thenReturn(response);
        var mvc = mvc();
        String url = "/api/v1/student/materials/" + document + "/pages/2/annotations";
        mvc.perform(get(url)).andExpect(status().isOk()).andExpect(jsonPath("$.documentId").value(document.toString()))
                .andExpect(jsonPath("$.documentVersion").value(1)).andExpect(jsonPath("$.pageNumber").value(2))
                .andExpect(jsonPath("$.revision").value(0)).andExpect(jsonPath("$.marks").isArray());
        mvc.perform(put(url).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"documentVersion\":1,\"revision\":0,\"marks\":[]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.marks").isEmpty());
    }

    /** No args; invalid input surfaces the standard 422 envelope. */
    @Test void invalidBodyReturnsStandardError() throws Exception {
        when(annotations.save(eq(student), eq(document), eq(2), any())).thenThrow(
                new ValidationException("INVALID_ANNOTATIONS", "Invalid synthetic vector"));
        mvc().perform(put("/api/v1/student/materials/" + document + "/pages/2/annotations")
                .contentType(MediaType.APPLICATION_JSON).content("{\"documentVersion\":0,\"revision\":-1,\"marks\":null}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("INVALID_ANNOTATIONS"));
    }
}
