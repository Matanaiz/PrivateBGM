package com.privatebgm.stats.dto;

import java.util.List;

public record AnnualStatsResponse(Integer year, Long total, List<QuarterCount> quarters) {
    public record QuarterCount(Integer quarter, Long count) {
    }
}
