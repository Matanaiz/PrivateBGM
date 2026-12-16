package com.privatebgm.footprint;

import com.privatebgm.common.ApiResponse;
import com.privatebgm.common.PageResult;
import com.privatebgm.footprint.dto.CreateFootprintRequest;
import com.privatebgm.footprint.dto.FootprintOverview;
import com.privatebgm.footprint.dto.FootprintResponse;
import com.privatebgm.footprint.dto.UpdateFootprintRequest;
import com.privatebgm.footprint.entity.FootprintStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import java.math.BigDecimal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/footprints")
public class FootprintController {
    private final FootprintService footprintService;

    public FootprintController(FootprintService footprintService) {
        this.footprintService = footprintService;
    }

    @GetMapping
    public ApiResponse<PageResult<FootprintResponse>> list(
            @RequestParam(required = false) FootprintStatus status,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DecimalMin("5.0") @DecimalMax("10.0") BigDecimal rating,
            @RequestParam(required = false) Boolean fivePlus,
            @RequestParam(required = false) Boolean unrated,
            @RequestParam(defaultValue = "AIR_DATE") String sort,
            @RequestParam(defaultValue = "desc") String order,
            @RequestParam(defaultValue = "1") @Min(1) long page,
            @RequestParam(defaultValue = "12") @Min(1) @Max(100) long size) {
        return ApiResponse.ok(footprintService.list(status, keyword, rating, fivePlus, unrated, sort, order, page, size));
    }

    @GetMapping("/overview")
    public ApiResponse<FootprintOverview> overview() {
        return ApiResponse.ok(footprintService.overview());
    }

    @PostMapping
    public ApiResponse<FootprintResponse> create(@Valid @RequestBody CreateFootprintRequest request) {
        return ApiResponse.ok(footprintService.create(request));
    }

    @PutMapping("/{id}")
    public ApiResponse<FootprintResponse> update(@PathVariable @Min(1) long id,
                                                  @Valid @RequestBody UpdateFootprintRequest request) {
        return ApiResponse.ok(footprintService.update(id, request));
    }

    @DeleteMapping("/{id}")
    public ApiResponse<Void> delete(@PathVariable @Min(1) long id) {
        footprintService.delete(id);
        return ApiResponse.ok();
    }
}
