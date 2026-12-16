package com.privatebgm.subject;

import com.privatebgm.bangumi.BangumiClient;
import com.privatebgm.footprint.mapper.UserSubjectMapper;
import com.privatebgm.subject.entity.SubjectEntity;
import com.privatebgm.subject.mapper.SubjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "app.bangumi.mode=OFFLINE")
@AutoConfigureMockMvc
class OfflineModeIntegrationTest {
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private UserSubjectMapper userSubjectMapper;
    @Autowired
    private SubjectMapper subjectMapper;
    @MockBean
    private BangumiClient bangumiClient;

    @BeforeEach
    void setUp() {
        userSubjectMapper.delete(null);
        subjectMapper.delete(null);
    }

    @Test
    void snapshotCanBeSearchedAndAddedToPersistentFootprints() throws Exception {
        mockMvc.perform(get("/api/subjects/search").param("keyword", "芙莉莲"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.offline").value(true))
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].bgmSubjectId").value(400602));

        mockMvc.perform(get("/api/subjects/season").param("year", "2023").param("quarter", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.offline").value(true))
                .andExpect(jsonPath("$.data.records[0].nameCn").value("葬送的芙莉莲"));

        mockMvc.perform(post("/api/footprints").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":400602,\"status\":\"ON_HOLD\",\"comment\":\"离线添加\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.subject.nameCn").value("葬送的芙莉莲"))
                .andExpect(jsonPath("$.data.status").value("ON_HOLD"));

        mockMvc.perform(get("/api/footprints"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].comment").value("离线添加"));
        verifyNoInteractions(bangumiClient);
    }

    @Test
    void staleDatabaseCacheRemainsAvailableOffline() throws Exception {
        SubjectEntity cached = new SubjectEntity();
        cached.setBgmSubjectId(328609L);
        cached.setName("ぼっち・ざ・ろっく！");
        cached.setNameCn("孤独摇滚！（本地缓存）");
        cached.setCoverUrl("");
        cached.setType(2);
        cached.setAirDate("2022-10");
        cached.setEpsCount(0);
        cached.setSummary("过期但可离线读取的缓存");
        cached.setCreatedAt(LocalDateTime.now().minusDays(3));
        cached.setUpdatedAt(LocalDateTime.now().minusDays(2));
        subjectMapper.insert(cached);

        mockMvc.perform(get("/api/subjects/{id}", 328609))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.offline").value(true))
                .andExpect(jsonPath("$.data.nameCn").value("孤独摇滚！（本地缓存）"))
                .andExpect(jsonPath("$.data.summary").value("过期但可离线读取的缓存"));
        verifyNoInteractions(bangumiClient);
    }
}
