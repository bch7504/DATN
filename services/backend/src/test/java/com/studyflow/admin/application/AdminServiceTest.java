package com.studyflow.admin.application;

import com.studyflow.admin.api.AdminModels;
import com.studyflow.admin.infrastructure.AdminJdbcStore;
import com.studyflow.common.exception.ApiException;
import com.studyflow.common.exception.ValidationException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Synthetic valid and invalid Admin business-contract cases. */
class AdminServiceTest {
    private static final UUID ADMIN = UUID.fromString("11111111-1111-1111-1111-111111111111");
    private static final UUID TARGET = UUID.fromString("22222222-2222-2222-2222-222222222222");
    private static final Instant NOW = Instant.parse("2026-10-29T10:00:00Z");
    private AdminJdbcStore store;
    private AdminService service;

    /** Args: none. Input: mock app store and fixed time. Output: service. Errors: setup failure. */
    @BeforeEach
    void setUp() {
        store = mock(AdminJdbcStore.class);
        service = new AdminService(store, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    /** Args: none. Input: valid code/name/credits. Output: normalized Subject and safe audit. Errors: assertion failure. */
    @Test
    void createsSubjectAndAuditsIt() {
        AdminModels.Subject result = service.createSubject(ADMIN,
                new AdminModels.SubjectInput("int101", "Lập trình", 3, null, null), "req_test");
        assertThat(result.code()).isEqualTo("INT101");
        assertThat(result.status()).isEqualTo("ACTIVE");
        verify(store).insertSubject(eq(result), eq(NOW));
        verify(store).audit(ADMIN, "SUBJECT_CREATED", "SUBJECT", result.id(), "SUCCESS", "req_test", NOW);
    }

    /** Args: none. Input: invalid zero credits. Output: 422, no insert or audit. Errors: assertion failure. */
    @Test
    void rejectsInvalidSubjectWithoutWriting() {
        assertThatThrownBy(() -> service.createSubject(ADMIN,
                new AdminModels.SubjectInput("INT101", "Lập trình", 0, null, null), "req_test"))
                .isInstanceOf(ValidationException.class);
        verify(store, never()).insertSubject(any(), any());
        verify(store, never()).audit(any(), any(), any(), any(), any(), any(), any());
    }

    /** Args: none. Input: active Teacher account being locked. Output: changed account, revoked sessions, audit. */
    @Test
    void lockingAccountRevokesRefreshAndOldRoleToken() {
        AdminModels.User active = new AdminModels.User(TARGET, "teacher@ptit.edu.vn", "teacher",
                "Teacher", "TEACHER", "ACTIVE", NOW);
        AdminModels.User locked = new AdminModels.User(TARGET, "teacher@ptit.edu.vn", "teacher",
                "Teacher", "TEACHER", "LOCKED", NOW);
        when(store.user(TARGET)).thenReturn(Optional.of(active), Optional.of(locked));
        AdminModels.User result = service.updateUser(ADMIN, TARGET,
                new AdminModels.UserUpdate(null, "LOCKED"), "req_test");
        assertThat(result.status()).isEqualTo("LOCKED");
        verify(store).updateUser(TARGET, "TEACHER", "LOCKED", NOW);
        verify(store).revokeRefreshTokens(TARGET, NOW);
        verify(store).audit(ADMIN, "USER_UPDATED", "USER", TARGET, "SUCCESS", "req_test", NOW);
    }

    /** Args: none. Input: target is current Admin. Output: conflict and no mutation. Errors: assertion failure. */
    @Test
    void cannotLockOwnAdminAccount() {
        when(store.user(ADMIN)).thenReturn(Optional.of(new AdminModels.User(ADMIN, "a@ptit.edu.vn", "a", "A",
                "ADMIN", "ACTIVE", NOW)));
        assertThatThrownBy(() -> service.updateUser(ADMIN, ADMIN,
                new AdminModels.UserUpdate(null, "LOCKED"), "req_test"))
                .isInstanceOf(ApiException.class).hasMessageContaining("Không thể tự đổi");
        verify(store, never()).updateUser(any(), any(), any(), any());
    }

    /** Args: none. Input: invalid null feedback status. Output: 422 instead of NPE. Errors: assertion failure. */
    @Test
    void rejectsMissingFeedbackStatus() {
        when(store.feedback(TARGET)).thenReturn(Optional.of(new AdminModels.Feedback(TARGET, ADMIN, "BUG", "x", "y",
                "OPEN", null, NOW, NOW)));
        assertThatThrownBy(() -> service.updateFeedback(ADMIN, TARGET,
                new AdminModels.FeedbackUpdate(null, null), "req_test"))
                .isInstanceOf(ValidationException.class);
        verify(store, never()).updateFeedback(any(), any(), any(), any(), any());
    }
    /** Role changes are rejected even when a caller bypasses the form and supplies a status. */
    @Test void rejectsEveryRoleChangeBeforeWriting() {
        assertThatThrownBy(()->service.updateUser(ADMIN,TARGET,new AdminModels.UserUpdate("TEACHER","ACTIVE"),"req"))
                .isInstanceOf(ValidationException.class).hasMessageContaining("Không đổi vai trò");
        verifyNoInteractions(store);
    }

    /** Soft deletion records a single safe audit without touching any learner/resource store. */
    @Test void deletesOfferingAndAuditsOnce() {
        when(store.softDeleteOffering(TARGET,NOW)).thenReturn(1);
        service.deleteOffering(ADMIN,TARGET,"req");
        verify(store).audit(ADMIN,"COURSE_DELETED","COURSE_OFFERING",TARGET,"SUCCESS","req",NOW);
    }

    /** Repeating a deletion is idempotent and does not duplicate the original audit. */
    @Test void repeatedOfferingDeletionDoesNotAuditAgain() {
        when(store.offeringExistsIncludingDeleted(TARGET)).thenReturn(true);
        service.deleteOffering(ADMIN,TARGET,"req");
        verify(store,never()).audit(any(),any(),any(),any(),any(),any(),any());
    }

    /** An unknown target returns a safe not-found business error, never a fake success. */
    @Test void cannotDeleteUnknownOffering() {
        assertThatThrownBy(()->service.deleteOffering(ADMIN,TARGET,"req"))
                .isInstanceOf(ApiException.class).hasMessageContaining("Không tìm thấy lớp");
        verify(store,never()).audit(any(),any(),any(),any(),any(),any(),any());
    }

    /** Explicit false revokes only AI, audits once and leaves account sessions intact. */
    @Test void aiRevocationDoesNotLogOutOrLockTeacherWithActiveClasses() {
        AdminModels.User before=new AdminModels.User(TARGET,"t@example.test","t@example.test","T",
                "TEACHER","ACTIVE",NOW,null,null,null,true);
        AdminModels.User after=new AdminModels.User(TARGET,"t@example.test","t@example.test","T",
                "TEACHER","ACTIVE",NOW,null,null,null,false);
        when(store.user(TARGET)).thenReturn(Optional.of(before),Optional.of(after));
        assertThat(service.updateUser(ADMIN,TARGET,new AdminModels.UserUpdate(null,null,false),"req").aiEnabled()).isFalse();
        verify(store).updateAiAccess(TARGET,false,NOW);
        verify(store).audit(ADMIN,"USER_AI_REVOKED","USER",TARGET,"SUCCESS","req",NOW);
        verify(store,never()).revokeRefreshTokens(any(),any());
        verify(store,never()).updateUser(any(),any(),any(),any());
        verify(store,never()).hasActiveTeacherClasses(any());
    }

    /** Repeated permission mutations are idempotent and do not duplicate audit events. */
    @Test void unchangedGrantDoesNotWriteOrAudit() {
        when(store.user(TARGET)).thenReturn(Optional.of(new AdminModels.User(TARGET,"s@example.test",
                "s@example.test","S","STUDENT","ACTIVE",NOW,null,null,null,false)));
        service.updateUser(ADMIN,TARGET,new AdminModels.UserUpdate(null,null,false),"req");
        verify(store,never()).updateAiAccess(any(),org.mockito.ArgumentMatchers.anyBoolean(),any());
        verify(store,never()).audit(any(),any(),any(),any(),any(),any(),any());
    }

    /** Args: none. Input: LOCKED/ARCHIVED class. Output: ACTIVE class and COURSE_REOPENED audit. */
    @Test
    void reopensLockedOrArchivedOfferingAndAudits() {
        AdminModels.Offering offering = new AdminModels.Offering(TARGET, "KTS-01", "Kỹ thuật số", "KTS", "HK1",
                ADMIN, "GV", "ACTIVE", 3, NOW);
        when(store.offering(TARGET)).thenReturn(Optional.of(offering));
        when(store.reopenOffering(TARGET, NOW)).thenReturn(1);

        AdminModels.Offering result = service.reopenOffering(ADMIN, TARGET, "req_reopen");

        assertThat(result.status()).isEqualTo("ACTIVE");
        verify(store).reopenOffering(TARGET, NOW);
        verify(store).audit(ADMIN, "COURSE_REOPENED", "COURSE_OFFERING", TARGET, "SUCCESS", "req_reopen", NOW);
    }

    /** Args: none. Input: class already ACTIVE (no row changed). Output: 409 COURSE_ALREADY_ACTIVE, no audit. */
    @Test
    void reopeningActiveOfferingIsConflictWithoutAudit() {
        when(store.offering(TARGET)).thenReturn(Optional.of(new AdminModels.Offering(TARGET, "KTS-01", "Kỹ thuật số",
                "KTS", "HK1", ADMIN, "GV", "ACTIVE", 0, NOW)));
        when(store.reopenOffering(TARGET, NOW)).thenReturn(0);

        assertThatThrownBy(() -> service.reopenOffering(ADMIN, TARGET, "req_reopen"))
                .isInstanceOf(ApiException.class)
                .satisfies(error -> assertThat(((ApiException) error).code()).isEqualTo("COURSE_ALREADY_ACTIVE"));
        verify(store, never()).audit(any(), any(), any(), any(), any(), any(), any());
    }

    /** Args: none. Input: unknown class id. Output: 404 COURSE_NOT_FOUND before any update. */
    @Test
    void reopeningMissingOfferingIsNotFound() {
        when(store.offering(TARGET)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.reopenOffering(ADMIN, TARGET, "req_reopen"))
                .isInstanceOf(ApiException.class)
                .satisfies(error -> assertThat(((ApiException) error).code()).isEqualTo("COURSE_NOT_FOUND"));
        verify(store, never()).reopenOffering(any(), any());
    }

    /** Args: none. Input: database rejects reopening (soft-deleted class). Output: 409 COURSE_DELETED, no audit. */
    @Test
    void reopeningDeletedOfferingIsConflict() {
        when(store.offering(TARGET)).thenReturn(Optional.of(new AdminModels.Offering(TARGET, "KTS-01", "Kỹ thuật số",
                "KTS", "HK1", ADMIN, "GV", "LOCKED", 0, NOW)));
        when(store.reopenOffering(TARGET, NOW)).thenThrow(new org.springframework.dao.DataIntegrityViolationException("deleted"));

        assertThatThrownBy(() -> service.reopenOffering(ADMIN, TARGET, "req_reopen"))
                .isInstanceOf(ApiException.class)
                .satisfies(error -> assertThat(((ApiException) error).code()).isEqualTo("COURSE_DELETED"));
        verify(store, never()).audit(any(), any(), any(), any(), any(), any(), any());
    }
}
