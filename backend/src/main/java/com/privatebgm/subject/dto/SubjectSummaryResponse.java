package com.privatebgm.subject.dto;

import com.privatebgm.bangumi.BangumiModels;
import com.privatebgm.subject.entity.SubjectEntity;

import java.math.BigDecimal;

public record SubjectSummaryResponse(Long bgmSubjectId, String name, String nameCn, String coverUrl,
                                     String airDate, Integer epsCount, BigDecimal ratingScore,
                                     Long footprintId, String status) {
    public static SubjectSummaryResponse fromRemote(BangumiModels.Subject subject) {
        return new SubjectSummaryResponse(subject.id(), safe(subject.name()), safe(subject.name_cn()),
                subject.cover(), safe(subject.date()), subject.eps() == null ? 0 : subject.eps(),
                subject.score(), null, null);
    }

    public static SubjectSummaryResponse fromEntity(SubjectEntity subject) {
        return new SubjectSummaryResponse(subject.getBgmSubjectId(), subject.getName(), subject.getNameCn(),
                subject.getCoverUrl(), subject.getAirDate(), subject.getEpsCount(), subject.getRatingScore(),
                null, null);
    }

    public SubjectSummaryResponse withFootprint(Long id, String footprintStatus) {
        return new SubjectSummaryResponse(bgmSubjectId, name, nameCn, coverUrl, airDate, epsCount,
                ratingScore, id, footprintStatus);
    }

    private static String safe(String value) {
        return value == null ? "" : value;
    }
}
