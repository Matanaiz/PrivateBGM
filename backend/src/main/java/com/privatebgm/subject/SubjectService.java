package com.privatebgm.subject;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.privatebgm.bangumi.BangumiClient;
import com.privatebgm.bangumi.BangumiMode;
import com.privatebgm.bangumi.BangumiModels;
import com.privatebgm.common.BusinessException;
import com.privatebgm.common.PageResult;
import com.privatebgm.footprint.entity.UserSubjectEntity;
import com.privatebgm.footprint.mapper.UserSubjectMapper;
import com.privatebgm.security.CurrentUserService;
import com.privatebgm.subject.dto.SeasonResponse;
import com.privatebgm.subject.dto.SubjectDetailResponse;
import com.privatebgm.subject.dto.SubjectSummaryResponse;
import com.privatebgm.subject.entity.SubjectEntity;
import com.privatebgm.subject.mapper.SubjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class SubjectService {
    private static final Logger log = LoggerFactory.getLogger(SubjectService.class);
    private final BangumiClient bangumiClient;
    private final SubjectMapper subjectMapper;
    private final UserSubjectMapper userSubjectMapper;
    private final CurrentUserService currentUserService;
    private final OfflineCatalogService offlineCatalogService;
    private final long subjectCacheHours;
    private final BangumiMode mode;

    public SubjectService(BangumiClient bangumiClient, SubjectMapper subjectMapper,
                          UserSubjectMapper userSubjectMapper, CurrentUserService currentUserService,
                          OfflineCatalogService offlineCatalogService,
                          @Value("${app.bangumi.subject-cache-hours:24}") long subjectCacheHours,
                          @Value("${app.bangumi.mode:AUTO}") String mode) {
        this.bangumiClient = bangumiClient;
        this.subjectMapper = subjectMapper;
        this.userSubjectMapper = userSubjectMapper;
        this.currentUserService = currentUserService;
        this.offlineCatalogService = offlineCatalogService;
        this.subjectCacheHours = subjectCacheHours;
        this.mode = BangumiMode.valueOf(mode.trim().toUpperCase(Locale.ROOT));
    }

    public List<SubjectSummaryResponse> discover(String tag, boolean daily) {
        if (mode == BangumiMode.OFFLINE) return List.of();
        int today = java.time.LocalDate.now().getDayOfWeek().getValue();
        var subjects = daily ? bangumiClient.calendar().stream()
                .filter(day -> day.weekday().id() == today)
                .flatMap(day -> day.items().stream()).toList() : bangumiClient.popular(tag);
        return subjects.stream().map(SubjectSummaryResponse::fromRemote).toList();
    }

    public SeasonResponse getSeason(int year, int quarter, String sort) {
        if (mode == BangumiMode.OFFLINE) {
            return offlineSeason(year, quarter, sort);
        }
        try {
            List<SubjectSummaryResponse> records = withFootprints(bangumiClient.getSeason(year, quarter, sort).stream()
                    .map(SubjectSummaryResponse::fromRemote).toList());
            return new SeasonResponse(year, quarter, records, false);
        } catch (BusinessException exception) {
            if (mode != BangumiMode.AUTO || !isUpstreamFailure(exception)) {
                throw exception;
            }
            log.warn("Bangumi 季度请求不可用，改用本地缓存与快照：{}", exception.getMessage());
            return offlineSeason(year, quarter, sort);
        }
    }

    public PageResult<SubjectSummaryResponse> search(String keyword, Integer year, Integer quarter,
                                                     int limit, int offset) {
        if (quarter != null && year == null) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "按季度筛选时请同时选择年份");
        }
        if (mode == BangumiMode.OFFLINE) {
            return offlineSearch(keyword, year, quarter, limit, offset);
        }
        try {
            BangumiModels.PagedSubject result = bangumiClient.search(
                    new BangumiClient.SearchCriteria(keyword, year, quarter, limit, offset));
            if (result == null) {
                throw new BusinessException(HttpStatus.BAD_GATEWAY, "Bangumi 返回了空搜索结果");
            }
            return new PageResult<>(withFootprints(result.safeData().stream()
                    .map(SubjectSummaryResponse::fromRemote).toList()), result.total(),
                    offset / limit + 1L, limit, false);
        } catch (BusinessException exception) {
            if (mode != BangumiMode.AUTO || !isUpstreamFailure(exception)) {
                throw exception;
            }
            log.warn("Bangumi 搜索不可用，改用本地缓存与快照：{}", exception.getMessage());
            return offlineSearch(keyword, year, quarter, limit, offset);
        }
    }

    public SubjectDetailResponse getDetail(long bgmId) {
        ResolvedSubject resolved = resolveSubject(bgmId);
        SubjectDetailResponse detail = SubjectDetailResponse.fromEntity(resolved.subject(), resolved.offline());
        List<UserSubjectEntity> footprints = findFootprints(List.of(bgmId));
        if (!footprints.isEmpty()) {
            UserSubjectEntity footprint = footprints.get(0);
            return detail.withFootprint(footprint.getId(), footprint.getStatus().name());
        }
        return detail;
    }

    @Transactional
    public SubjectEntity ensureSubject(long bgmId) {
        return resolveSubject(bgmId).subject();
    }

    private ResolvedSubject resolveSubject(long bgmId) {
        SubjectEntity existing = findLocal(bgmId);
        if (mode == BangumiMode.OFFLINE) {
            if (existing != null) {
                return new ResolvedSubject(existing, true);
            }
            return new ResolvedSubject(saveSnapshot(findSnapshot(bgmId)), true);
        }
        if (isFresh(existing)) {
            return new ResolvedSubject(existing, false);
        }
        try {
            BangumiModels.Subject remote = bangumiClient.getSubject(bgmId);
            if (remote == null) {
                throw new BusinessException(HttpStatus.BAD_GATEWAY, "Bangumi 返回了空条目");
            }
            return new ResolvedSubject(saveRemote(existing, remote), false);
        } catch (BusinessException exception) {
            if (mode != BangumiMode.AUTO || !isUpstreamFailure(exception)) {
                throw exception;
            }
            if (existing != null) {
                // 自动回退时，过期缓存也比没有资料更有用，并明确标记为离线数据。
                return new ResolvedSubject(existing, true);
            }
            return offlineCatalogService.findById(bgmId)
                    .map(entry -> new ResolvedSubject(saveSnapshot(entry), true))
                    .orElseThrow(() -> exception);
        }
    }

    private SeasonResponse offlineSeason(int year, int quarter, String sort) {
        Comparator<SubjectEntity> localSort = "score".equals(sort)
                ? Comparator.comparing(SubjectEntity::getRatingScore,
                        Comparator.nullsLast(Comparator.reverseOrder()))
                : Comparator.comparing(SubjectEntity::getAirDate,
                        Comparator.nullsLast(Comparator.naturalOrder()));
        List<SubjectSummaryResponse> records = offlineSubjects().values().stream()
                .filter(subject -> matchesDate(subject.getAirDate(), year, quarter))
                .sorted(localSort.thenComparing(subject -> safe(subject.getNameCn()).isBlank()
                        ? safe(subject.getName()) : subject.getNameCn()))
                .map(SubjectSummaryResponse::fromEntity).toList();
        return new SeasonResponse(year, quarter, withFootprints(records), true);
    }

    private PageResult<SubjectSummaryResponse> offlineSearch(String keyword, Integer year, Integer quarter,
                                                             int limit, int offset) {
        String normalizedKeyword = keyword.toLowerCase(Locale.ROOT);
        List<SubjectSummaryResponse> matches = offlineSubjects().values().stream()
                .filter(subject -> safe(subject.getName()).toLowerCase(Locale.ROOT).contains(normalizedKeyword)
                        || safe(subject.getNameCn()).toLowerCase(Locale.ROOT).contains(normalizedKeyword))
                .filter(subject -> year == null || matchesDate(subject.getAirDate(), year, quarter))
                .sorted(Comparator.comparing(subject -> safe(subject.getNameCn()).isBlank()
                        ? safe(subject.getName()) : subject.getNameCn()))
                .map(SubjectSummaryResponse::fromEntity).toList();
        int from = (int) Math.min((long) offset, matches.size());
        int to = (int) Math.min(from + (long) limit, matches.size());
        List<SubjectSummaryResponse> page = withFootprints(matches.subList(from, to));
        return new PageResult<>(page, matches.size(), offset / limit + 1L, limit, true);
    }

    private Map<Long, SubjectEntity> offlineSubjects() {
        Map<Long, SubjectEntity> merged = new LinkedHashMap<>();
        offlineCatalogService.entries().forEach(entry -> merged.put(entry.bgmSubjectId(), fromSnapshot(entry)));
        subjectMapper.selectList(null).forEach(subject -> merged.put(subject.getBgmSubjectId(), subject));
        return merged;
    }

    private SubjectEntity findLocal(long bgmId) {
        return subjectMapper.selectOne(new LambdaQueryWrapper<SubjectEntity>()
                .eq(SubjectEntity::getBgmSubjectId, bgmId));
    }

    private OfflineCatalogService.CatalogEntry findSnapshot(long bgmId) {
        return offlineCatalogService.findById(bgmId).orElseThrow(() -> new BusinessException(
                HttpStatus.NOT_FOUND, "本地缓存和快照中没有该条目，请联网后重试"));
    }

    private SubjectEntity saveSnapshot(OfflineCatalogService.CatalogEntry entry) {
        SubjectEntity subject = fromSnapshot(entry);
        subjectMapper.insert(subject);
        return subject;
    }

    private SubjectEntity fromSnapshot(OfflineCatalogService.CatalogEntry entry) {
        SubjectEntity subject = new SubjectEntity();
        subject.setBgmSubjectId(entry.bgmSubjectId());
        subject.setName(safe(entry.name()));
        subject.setNameCn(safe(entry.nameCn()));
        subject.setCoverUrl(safe(entry.coverUrl()));
        subject.setType(2);
        subject.setAirDate(safe(entry.airDate()));
        subject.setEpsCount(entry.epsCount() == null ? 0 : entry.epsCount());
        subject.setSummary(safe(entry.summary()));
        subject.setRatingScore(entry.ratingScore());
        return subject;
    }

    private SubjectEntity saveRemote(SubjectEntity existing, BangumiModels.Subject remote) {
        SubjectEntity subject = existing == null ? new SubjectEntity() : existing;
        subject.setBgmSubjectId(remote.id());
        subject.setName(safe(remote.name()));
        subject.setNameCn(safe(remote.name_cn()));
        subject.setCoverUrl(remote.cover());
        subject.setType(remote.type() == null ? 2 : remote.type());
        subject.setAirDate(safe(remote.date()));
        subject.setEpsCount(remote.eps() == null ? 0 : remote.eps());
        subject.setSummary(remote.summary() == null ? "" : remote.summary().substring(0,
                Math.min(remote.summary().length(), 10000)));
        subject.setRatingScore(remote.score());
        if (existing == null) {
            subjectMapper.insert(subject);
        } else {
            subjectMapper.updateById(subject);
        }
        return subject;
    }

    private boolean isFresh(SubjectEntity subject) {
        return subject != null && subject.getUpdatedAt() != null
                && subject.getUpdatedAt().isAfter(LocalDateTime.now().minusHours(subjectCacheHours));
    }

    private boolean isUpstreamFailure(BusinessException exception) {
        return exception.getStatus().value() == HttpStatus.TOO_MANY_REQUESTS.value()
                || exception.getStatus().is5xxServerError();
    }

    private boolean matchesDate(String airDate, int year, Integer quarter) {
        if (airDate == null || airDate.length() < 7) {
            return false;
        }
        try {
            int subjectYear = Integer.parseInt(airDate.substring(0, 4));
            int month = Integer.parseInt(airDate.substring(5, 7));
            return subjectYear == year && (quarter == null || (month - 1) / 3 + 1 == quarter);
        } catch (NumberFormatException exception) {
            return false;
        }
    }

    private List<SubjectSummaryResponse> withFootprints(List<SubjectSummaryResponse> records) {
        List<Long> bgmIds = records.stream().map(SubjectSummaryResponse::bgmSubjectId).toList();
        if (bgmIds.isEmpty()) {
            return records;
        }
        List<SubjectEntity> subjects = subjectMapper.selectList(new LambdaQueryWrapper<SubjectEntity>()
                .in(SubjectEntity::getBgmSubjectId, bgmIds));
        Map<Long, Long> localToBgm = subjects.stream().collect(Collectors.toMap(SubjectEntity::getId,
                SubjectEntity::getBgmSubjectId));
        Map<Long, UserSubjectEntity> byBgmId = new HashMap<>();
        if (!subjects.isEmpty()) {
            userSubjectMapper.selectList(new LambdaQueryWrapper<UserSubjectEntity>()
                    .eq(UserSubjectEntity::getUserId, currentUserService.getCurrentUserId())
                    .in(UserSubjectEntity::getSubjectId, subjects.stream().map(SubjectEntity::getId).toList()))
                    .forEach(item -> byBgmId.put(localToBgm.get(item.getSubjectId()), item));
        }
        return records.stream().map(record -> {
            UserSubjectEntity footprint = byBgmId.get(record.bgmSubjectId());
            return footprint == null ? record : record.withFootprint(footprint.getId(), footprint.getStatus().name());
        }).toList();
    }

    private List<UserSubjectEntity> findFootprints(List<Long> bgmIds) {
        List<SubjectEntity> subjects = subjectMapper.selectList(new LambdaQueryWrapper<SubjectEntity>()
                .in(SubjectEntity::getBgmSubjectId, bgmIds));
        if (subjects.isEmpty()) {
            return List.of();
        }
        Map<Long, SubjectEntity> byId = subjects.stream().collect(Collectors.toMap(SubjectEntity::getId,
                Function.identity()));
        return userSubjectMapper.selectList(new LambdaQueryWrapper<UserSubjectEntity>()
                        .eq(UserSubjectEntity::getUserId, currentUserService.getCurrentUserId())
                        .in(UserSubjectEntity::getSubjectId, byId.keySet())).stream()
                .filter(item -> bgmIds.contains(byId.get(item.getSubjectId()).getBgmSubjectId()))
                .toList();
    }

    private static String safe(String value) {
        return value == null ? "" : value;
    }

    private record ResolvedSubject(SubjectEntity subject, boolean offline) {
    }
}
