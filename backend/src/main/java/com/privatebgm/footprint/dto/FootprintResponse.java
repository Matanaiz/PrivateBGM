package com.privatebgm.footprint.dto;

import com.privatebgm.footprint.entity.FootprintStatus;
import com.privatebgm.footprint.entity.UserSubjectEntity;
import com.privatebgm.subject.dto.SubjectSummaryResponse;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record FootprintResponse(Long id, SubjectSummaryResponse subject, FootprintStatus status,
                                BigDecimal rating, Boolean fivePlus, String comment,
                                LocalDateTime ratedAt, Boolean isPublic, LocalDate startedAt,
                                LocalDate finishedAt, LocalDateTime createdAt, LocalDateTime updatedAt) {
    public static FootprintResponse from(UserSubjectEntity item, SubjectSummaryResponse subject) {
        return new FootprintResponse(item.getId(), subject, item.getStatus(), item.getRating(),
                Boolean.TRUE.equals(item.getFivePlus()), item.getComment(),
                item.getRatedAt(), item.getIsPublic(), item.getStartedAt(), item.getFinishedAt(),
                item.getCreatedAt(), item.getUpdatedAt());
    }
}
