package com.privatebgm.subject.dto;

import com.privatebgm.subject.entity.SubjectEntity;

import java.math.BigDecimal;

public record SubjectDetailResponse(Long bgmSubjectId, String name, String nameCn, String coverUrl,
                                    String airDate, Integer epsCount, BigDecimal ratingScore,
                                    String summary, Long footprintId, String status, boolean offline) {
    public static SubjectDetailResponse fromEntity(SubjectEntity subject, boolean offline) {
        return new SubjectDetailResponse(subject.getBgmSubjectId(), subject.getName(), subject.getNameCn(),
                subject.getCoverUrl(), subject.getAirDate(), subject.getEpsCount(), subject.getRatingScore(),
                subject.getSummary(), null, null, offline);
    }

    public SubjectDetailResponse withFootprint(Long id, String footprintStatus) {
        return new SubjectDetailResponse(bgmSubjectId, name, nameCn, coverUrl, airDate, epsCount,
                ratingScore, summary, id, footprintStatus, offline);
    }
}
