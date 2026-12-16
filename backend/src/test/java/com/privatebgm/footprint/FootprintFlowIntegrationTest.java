package com.privatebgm.footprint;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.privatebgm.bangumi.BangumiClient;
import com.privatebgm.bangumi.BangumiModels;
import com.privatebgm.footprint.mapper.UserSubjectMapper;
import com.privatebgm.subject.mapper.SubjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class FootprintFlowIntegrationTest {
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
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
        BangumiModels.Subject remote = new BangumiModels.Subject(1001L, "Test Anime", "测试动画", 2,
                "2026-10-01", 12, "简介", null,
                new BangumiModels.Rating(new BigDecimal("8.8"), 100), 1);
        when(bangumiClient.getSubject(anyLong())).thenReturn(remote);
    }

    @Test
    void footprintRulesAndAnnualStatsWorkTogether() throws Exception {
        String createBody = """
                {"bgmSubjectId":1001,"status":"ON_HOLD","rating":10,"fivePlus":true,"comment":"很喜欢"}
                """;
        String response = mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON).content(createBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.data.status").value("ON_HOLD"))
                .andExpect(jsonPath("$.data.fivePlus").value(true))
                .andReturn().getResponse().getContentAsString();
        JsonNode created = objectMapper.readTree(response).path("data");
        long id = created.path("id").asLong();

        mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON).content(createBody))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(409))
                .andExpect(jsonPath("$.data.id").value(id));

        String completeBody = """
                {"status":"COLLECT","rating":10,"fivePlus":true,"comment":"很喜欢"}
                """;
        mockMvc.perform(put("/api/footprints/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON).content(completeBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("COLLECT"))
                .andExpect(jsonPath("$.data.finishedAt").value(org.hamcrest.Matchers.notNullValue()));

        String lowerRatingBody = """
                {"status":"COLLECT","rating":8,"fivePlus":true,"comment":"更新短评"}
                """;
        mockMvc.perform(put("/api/footprints/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON).content(lowerRatingBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rating").value(8))
                .andExpect(jsonPath("$.data.fivePlus").value(false))
                .andExpect(jsonPath("$.data.comment").value("更新短评"));

        mockMvc.perform(get("/api/footprints").param("status", "COLLECT"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].subject.nameCn").value("测试动画"));

        mockMvc.perform(get("/api/stats/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.quarters.length()").value(1))
                .andExpect(jsonPath("$.data.quarters[0].quarter").value("2026-Q4"))
                .andExpect(jsonPath("$.data.quarters[0].count").value(1))
                .andExpect(jsonPath("$.data.unknownCount").value(0));
    }

    @Test
    void ratingFiltersSupportExactScoreFivePlusAndUnrated() throws Exception {
        String response = mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":1001,\"status\":\"COLLECT\",\"rating\":10,\"fivePlus\":true}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).path("data").path("id").asLong();

        mockMvc.perform(get("/api/footprints").param("fivePlus", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));
        mockMvc.perform(get("/api/footprints").param("rating", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));
        mockMvc.perform(get("/api/footprints").param("rating", "8"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(0));

        mockMvc.perform(put("/api/footprints/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"COLLECT\",\"rating\":8,\"fivePlus\":false}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/footprints").param("rating", "8"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));
        mockMvc.perform(get("/api/footprints").param("fivePlus", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(0));

        mockMvc.perform(put("/api/footprints/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"COLLECT\",\"rating\":null,\"fivePlus\":false}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/footprints").param("unrated", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));
        mockMvc.perform(get("/api/footprints").param("rating", "0"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void halfStepRatingsAndAirDateSortingWork() throws Exception {
        String response = mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":1001,\"status\":\"COLLECT\",\"rating\":6.5,\"fivePlus\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rating").value(6.5))
                .andExpect(jsonPath("$.data.fivePlus").value(false))
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).path("data").path("id").asLong();

        mockMvc.perform(get("/api/footprints").param("rating", "6.5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));
        mockMvc.perform(get("/api/footprints").param("rating", "6"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(0));
        mockMvc.perform(get("/api/footprints").param("sort", "AIR_DATE").param("order", "asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.records[0].subject.airDate").value("2026-10-01"));
        mockMvc.perform(put("/api/footprints/{id}", id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"COLLECT\",\"rating\":6.25,\"fivePlus\":false}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void fivePlusSortsAboveRegularFiveStars() throws Exception {
        when(bangumiClient.getSubject(anyLong())).thenAnswer(invocation -> {
            long bgmId = invocation.getArgument(0);
            return new BangumiModels.Subject(bgmId, "Test Anime " + bgmId, "测试动画" + bgmId, 2,
                    "2026-10-01", 12, "简介", null,
                    new BangumiModels.Rating(new BigDecimal("8.8"), 100), 1);
        });
        mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":1001,\"status\":\"COLLECT\",\"rating\":10,\"fivePlus\":true}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":1002,\"status\":\"COLLECT\",\"rating\":10,\"fivePlus\":false}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/footprints").param("sort", "RATING").param("order", "desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.records[0].fivePlus").value(true))
                .andExpect(jsonPath("$.data.records[1].fivePlus").value(false));
        mockMvc.perform(get("/api/footprints").param("sort", "RATING").param("order", "asc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.records[0].fivePlus").value(false))
                .andExpect(jsonPath("$.data.records[1].fivePlus").value(true));
    }

    @Test
    void keywordSearchesChineseAndOriginalNamesWithOtherFilters() throws Exception {
        mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":1001,\"status\":\"COLLECT\",\"rating\":8.5}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/footprints").param("keyword", "测试"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records[0].subject.nameCn").value("测试动画"));
        mockMvc.perform(get("/api/footprints").param("keyword", "test anime"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));
        mockMvc.perform(get("/api/footprints").param("keyword", "不存在的番剧"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(0));
        mockMvc.perform(get("/api/footprints")
                        .param("keyword", "测试").param("status", "ON_HOLD"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(0));
        mockMvc.perform(get("/api/footprints")
                        .param("keyword", "测试").param("rating", "8.5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1));
    }

    @Test
    void airDateDescendingIsTheDefaultSort() throws Exception {
        when(bangumiClient.getSubject(anyLong())).thenAnswer(invocation -> {
            long bgmId = invocation.getArgument(0);
            String airDate = bgmId == 1001L ? "2026-10-01" : "2020-01-01";
            return new BangumiModels.Subject(bgmId, "Test Anime " + bgmId, "测试动画" + bgmId, 2,
                    airDate, 12, "简介", null,
                    new BangumiModels.Rating(new BigDecimal("8.8"), 100), 1);
        });
        mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":1001,\"status\":\"COLLECT\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":1002,\"status\":\"COLLECT\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/footprints"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.records[0].subject.bgmSubjectId").value(1001))
                .andExpect(jsonPath("$.data.records[1].subject.bgmSubjectId").value(1002));
    }

    @Test
    void airDateStatsGroupByQuarterAndIncludeAllStatuses() throws Exception {
        when(bangumiClient.getSubject(anyLong())).thenAnswer(invocation -> {
            long bgmId = invocation.getArgument(0);
            String airDate = switch ((int) bgmId) {
                case 1001 -> "2024-01-10";
                case 1002 -> "2024-02-20";
                case 1003 -> "2023-12-01";
                case 1004 -> null;
                default -> "2024-03-01";
            };
            return new BangumiModels.Subject(bgmId, "Test Anime " + bgmId, "测试动画" + bgmId, 2,
                    airDate, 12, "简介", null,
                    new BangumiModels.Rating(new BigDecimal("8.8"), 100), 1);
        });
        for (int id = 1001; id <= 1004; id++) {
            mockMvc.perform(post("/api/footprints")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"bgmSubjectId\":" + id + ",\"status\":\"COLLECT\"}"))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post("/api/footprints")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bgmSubjectId\":1005,\"status\":\"ON_HOLD\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/stats/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(5))
                .andExpect(jsonPath("$.data.quarters.length()").value(2))
                .andExpect(jsonPath("$.data.quarters[0].quarter").value("2023-Q4"))
                .andExpect(jsonPath("$.data.quarters[0].count").value(1))
                .andExpect(jsonPath("$.data.quarters[1].quarter").value("2024-Q1"))
                .andExpect(jsonPath("$.data.quarters[1].count").value(3))
                .andExpect(jsonPath("$.data.unknownCount").value(1));
    }
}
