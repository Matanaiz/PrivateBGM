package com.privatebgm.subject;

import com.privatebgm.bangumi.BangumiClient;
import com.privatebgm.common.BusinessException;
import com.privatebgm.common.PageResult;
import com.privatebgm.footprint.mapper.UserSubjectMapper;
import com.privatebgm.security.CurrentUserService;
import com.privatebgm.subject.dto.SubjectSummaryResponse;
import com.privatebgm.subject.mapper.SubjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SubjectServiceTest {
    @Mock
    private BangumiClient bangumiClient;
    @Mock
    private SubjectMapper subjectMapper;
    @Mock
    private UserSubjectMapper userSubjectMapper;
    @Mock
    private CurrentUserService currentUserService;
    @Mock
    private OfflineCatalogService offlineCatalogService;

    @BeforeEach
    void setUp() {
    }

    @Test
    void autoModeFallsBackForUpstreamFailures() {
        when(bangumiClient.search(any())).thenThrow(new BusinessException(
                HttpStatus.BAD_GATEWAY, "网络不可用"));
        when(offlineCatalogService.entries()).thenReturn(List.of());
        when(subjectMapper.selectList(null)).thenReturn(List.of());

        PageResult<SubjectSummaryResponse> result = service("AUTO")
                .search("不存在", null, null, 20, 0);

        assertTrue(result.offline());
        assertTrue(result.records().isEmpty());
    }

    @Test
    void onlineModeDoesNotHideUpstreamFailures() {
        BusinessException failure = new BusinessException(HttpStatus.BAD_GATEWAY, "网络不可用");
        when(bangumiClient.getSeason(2026, 4, "heat")).thenThrow(failure);

        BusinessException actual = assertThrows(BusinessException.class,
                () -> service("ONLINE").getSeason(2026, 4, "heat"));

        assertSame(failure, actual);
        verify(offlineCatalogService, never()).entries();
    }

    @Test
    void autoModeDoesNotSwallowLocalValidationErrors() {
        BusinessException actual = assertThrows(BusinessException.class,
                () -> service("AUTO").search("测试", null, 2, 20, 0));

        assertSame(HttpStatus.BAD_REQUEST, actual.getStatus());
        verifyNoInteractions(bangumiClient, offlineCatalogService, subjectMapper,
                userSubjectMapper, currentUserService);
    }

    private SubjectService service(String mode) {
        return new SubjectService(bangumiClient, subjectMapper, userSubjectMapper, currentUserService,
                offlineCatalogService, 24, mode);
    }
}
