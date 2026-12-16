package com.privatebgm.stats;

import com.privatebgm.common.ApiResponse;
import com.privatebgm.stats.dto.AirDateStatsResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/stats")
public class StatsController {
    private final StatsService statsService;

    public StatsController(StatsService statsService) {
        this.statsService = statsService;
    }

    @GetMapping("/summary")
    public ApiResponse<AirDateStatsResponse> summary() {
        return ApiResponse.ok(statsService.airDateSummary());
    }
}
