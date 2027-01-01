package com.privatebgm.stats;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.privatebgm.footprint.entity.UserSubjectEntity;
import com.privatebgm.footprint.mapper.UserSubjectMapper;
import com.privatebgm.security.CurrentUserService;
import com.privatebgm.stats.dto.AirDateStatsResponse;
import com.privatebgm.subject.entity.SubjectEntity;
import com.privatebgm.subject.mapper.SubjectMapper;
import org.springframework.stereotype.Service;

import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class StatsService {
    private final UserSubjectMapper userSubjectMapper;
    private final SubjectMapper subjectMapper;
    private final GenreCache cache;
    private final CurrentUserService currentUserService;

    public StatsService(UserSubjectMapper userSubjectMapper, SubjectMapper subjectMapper,
                        CurrentUserService currentUserService, GenreCache cache) {
        this.cache = cache;
        this.userSubjectMapper = userSubjectMapper;
        this.subjectMapper = subjectMapper;
        this.currentUserService = currentUserService;
    }

    public AirDateStatsResponse airDateSummary() {
        List<UserSubjectEntity> footprints = userSubjectMapper.selectList(new LambdaQueryWrapper<UserSubjectEntity>()
                .eq(UserSubjectEntity::getUserId, currentUserService.getCurrentUserId()));
        Map<Long, SubjectEntity> subjects = footprints.isEmpty()
                ? Map.of()
                : subjectMapper.selectBatchIds(footprints.stream().map(UserSubjectEntity::getSubjectId).toList())
                        .stream().collect(Collectors.toMap(SubjectEntity::getId, Function.identity()));

        Map<String, Long> counts = new TreeMap<>();
        var entries = new java.util.ArrayList<AirDateStatsResponse.Entry>();
        boolean pending = false;
        long unknownCount = 0L;
        for (UserSubjectEntity footprint : footprints) {
            SubjectEntity subject = subjects.get(footprint.getSubjectId());
            String quarter = validAirQuarter(subject == null ? null : subject.getAirDate());
            if (subject != null) {
                var genres = cache.lookup(subject.getBgmSubjectId());
                pending |= genres.pending();
                String name = subject.getNameCn();
                entries.add(new AirDateStatsResponse.Entry(subject.getBgmSubjectId(),
                        name == null || name.isBlank() ? subject.getName() : name, subject.getCoverUrl(),
                        quarter, footprint.getStatus().name(), genres.tags()));
            }
            if (quarter == null) {
                unknownCount += 1;
            } else {
                counts.merge(quarter, 1L, Long::sum);
            }
        }
        List<AirDateStatsResponse.QuarterCount> quarters = counts.entrySet().stream()
                .map(entry -> new AirDateStatsResponse.QuarterCount(entry.getKey(), entry.getValue()))
                .toList();
        return new AirDateStatsResponse((long) footprints.size(), quarters, unknownCount, entries, pending, com.privatebgm.bangumi.Genres.ALL);
    }

    private String validAirQuarter(String airDate) {
        if (airDate == null || airDate.length() < 7) {
            return null;
        }
        try {
            YearMonth airMonth = YearMonth.parse(airDate.substring(0, 7));
            int quarter = (airMonth.getMonthValue() - 1) / 3 + 1;
            return "%d-Q%d".formatted(airMonth.getYear(), quarter);
        } catch (DateTimeParseException exception) {
            return null;
        }
    }
}
