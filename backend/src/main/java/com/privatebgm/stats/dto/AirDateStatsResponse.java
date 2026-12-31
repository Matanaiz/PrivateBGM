package com.privatebgm.stats.dto;

import java.util.List;

public record AirDateStatsResponse(Long total, List<QuarterCount> quarters, Long unknownCount,
                                   List<Entry> entries, boolean pending, List<String> genres) {
    public record Entry(long id, String title, String cover, String quarter, String status, List<String> genres) {}
    public record QuarterCount(String quarter, Long count) {
    }
}
