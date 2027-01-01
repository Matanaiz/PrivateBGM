package com.privatebgm.bangumi;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.util.List;

public final class BangumiModels {
    private BangumiModels() {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Images(String large, String common, String medium, String small, String grid) {
        public String bestCover() {
            if (common != null && !common.isBlank()) return common;
            if (medium != null && !medium.isBlank()) return medium;
            if (large != null && !large.isBlank()) return large;
            return small == null ? "" : small;
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Rating(BigDecimal score, Integer total) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Subject(long id, String name, String name_cn, Integer type, String date,
                          Integer eps, String summary, Images images, Rating rating, Integer rank,
                          List<Genres.Tag> tags) {
        public Subject(long id, String name, String name_cn, Integer type, String date,
                       Integer eps, String summary, Images images, Rating rating, Integer rank) {
            this(id, name, name_cn, type, date, eps, summary, images, rating, rank, List.of());
        }

        public String cover() {
            return images == null ? "" : images.bestCover();
        }

        public BigDecimal score() {
            return rating == null ? null : rating.score();
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record PagedSubject(long total, int limit, int offset, List<Subject> data) {
        public List<Subject> safeData() {
            return data == null ? List.of() : data;
        }
    }

}
