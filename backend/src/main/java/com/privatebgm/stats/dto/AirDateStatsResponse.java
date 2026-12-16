package com.privatebgm.stats.dto;

import java.util.List;

public record AirDateStatsResponse(Long total, List<QuarterCount> quarters, Long unknownCount) {
    public record QuarterCount(String quarter, Long count) {
    }
}
