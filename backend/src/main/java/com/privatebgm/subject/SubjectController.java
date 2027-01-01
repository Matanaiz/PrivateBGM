package com.privatebgm.subject;

import com.privatebgm.common.ApiResponse;
import com.privatebgm.bangumi.Genres;
import com.privatebgm.common.PageResult;
import com.privatebgm.subject.dto.SeasonResponse;
import com.privatebgm.subject.dto.SubjectDetailResponse;
import com.privatebgm.subject.dto.SubjectSummaryResponse;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Year;

@Validated
@RestController
@RequestMapping("/api/subjects")
public class SubjectController {
    private final SubjectService subjectService;

    public SubjectController(SubjectService subjectService) {
        this.subjectService = subjectService;
    }

    @GetMapping("/genres")
    public ApiResponse<java.util.List<String>> genres() {
        return ApiResponse.ok(Genres.ALL);
    }

    @GetMapping("/discover")
    public ApiResponse<java.util.List<SubjectSummaryResponse>> discover(
            @RequestParam(defaultValue = "") @Size(max = 20) String tag,
            @RequestParam(defaultValue = "false") boolean daily) {
        return ApiResponse.ok(subjectService.discover(tag.trim(), daily));
    }

    @GetMapping("/season")
    public ApiResponse<SeasonResponse> season(
            @RequestParam(required = false) @Min(value = 1900, message = "年份不正确") Integer year,
            @RequestParam(required = false) @Min(value = 1, message = "季度不正确")
            @Max(value = 4, message = "季度不正确") Integer quarter,
            @RequestParam(defaultValue = "heat") @Pattern(regexp = "heat|score", message = "排序方式不正确") String sort) {
        int currentYear = Year.now().getValue();
        int targetYear = year == null ? currentYear : year;
        int targetQuarter = quarter == null ? (java.time.LocalDate.now().getMonthValue() - 1) / 3 + 1 : quarter;
        return ApiResponse.ok(subjectService.getSeason(targetYear, targetQuarter, sort));
    }

    @GetMapping("/search")
    public ApiResponse<PageResult<SubjectSummaryResponse>> search(
            @RequestParam @NotBlank(message = "请输入搜索关键词")
            @Size(max = 100, message = "关键词不能超过 100 字") String keyword,
            @RequestParam(required = false) @Min(value = 1900, message = "年份不正确") Integer year,
            @RequestParam(required = false) @Min(value = 1, message = "季度不正确")
            @Max(value = 4, message = "季度不正确") Integer quarter,
            @RequestParam(defaultValue = "20") @Min(1) @Max(50) int limit,
            @RequestParam(defaultValue = "0") @Min(0) int offset) {
        return ApiResponse.ok(subjectService.search(keyword.trim(), year, quarter, limit, offset));
    }

    @GetMapping("/{bgmId}")
    public ApiResponse<SubjectDetailResponse> detail(@PathVariable @Min(1) long bgmId) {
        return ApiResponse.ok(subjectService.getDetail(bgmId));
    }
}
