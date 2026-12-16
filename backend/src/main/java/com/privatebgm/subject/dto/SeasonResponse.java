package com.privatebgm.subject.dto;

import java.util.List;

public record SeasonResponse(Integer year, Integer quarter, List<SubjectSummaryResponse> records,
                             boolean offline) {
}
