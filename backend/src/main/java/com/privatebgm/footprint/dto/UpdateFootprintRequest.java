package com.privatebgm.footprint.dto;

import com.privatebgm.footprint.entity.FootprintStatus;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateFootprintRequest(
        @NotNull(message = "请选择观看状态") FootprintStatus status,
        @DecimalMin(value = "5.0", message = "评分最低为 5 分") @DecimalMax(value = "10.0", message = "评分最高为 10 分") BigDecimal rating,
        Boolean fivePlus,
        @Size(max = 500, message = "短评不能超过 500 字") String comment) {
}
