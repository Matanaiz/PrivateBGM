package com.privatebgm.footprint;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.privatebgm.common.BusinessException;
import com.privatebgm.common.PageResult;
import com.privatebgm.footprint.dto.CreateFootprintRequest;
import com.privatebgm.footprint.dto.FootprintOverview;
import com.privatebgm.footprint.dto.FootprintResponse;
import com.privatebgm.footprint.dto.UpdateFootprintRequest;
import com.privatebgm.footprint.entity.FootprintStatus;
import com.privatebgm.footprint.entity.UserSubjectEntity;
import com.privatebgm.footprint.mapper.UserSubjectMapper;
import com.privatebgm.security.CurrentUserService;
import com.privatebgm.subject.SubjectService;
import com.privatebgm.stats.GenreCache;
import com.privatebgm.subject.dto.SubjectSummaryResponse;
import com.privatebgm.subject.entity.SubjectEntity;
import com.privatebgm.subject.mapper.SubjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class FootprintService {
    private final UserSubjectMapper userSubjectMapper;
    private final SubjectMapper subjectMapper;
    private final SubjectService subjectService;
    private final GenreCache genreCache;
    private final CurrentUserService currentUserService;

    public FootprintService(UserSubjectMapper userSubjectMapper, SubjectMapper subjectMapper,
                            SubjectService subjectService, CurrentUserService currentUserService, GenreCache genreCache) {
        this.genreCache = genreCache;
        this.userSubjectMapper = userSubjectMapper;
        this.subjectMapper = subjectMapper;
        this.subjectService = subjectService;
        this.currentUserService = currentUserService;
    }

    public PageResult<FootprintResponse> list(FootprintStatus status, String keyword, java.math.BigDecimal rating,
                                              Boolean fivePlus, Boolean unrated, String sort, String order,
                                              long page, long size) {
        Long userId = currentUserService.getCurrentUserId();
        com.baomidou.mybatisplus.core.conditions.query.QueryWrapper<UserSubjectEntity> wrapper =
                new com.baomidou.mybatisplus.core.conditions.query.QueryWrapper<>();
        wrapper.eq("user_id", userId)
                .eq(status != null, "status", status)
                .eq(rating != null, "rating", rating)
                .eq(Boolean.TRUE.equals(fivePlus), "five_plus", true)
                .isNull(Boolean.TRUE.equals(unrated), "rating");
        String normalizedKeyword = keyword == null ? "" : keyword.trim();
        if (!normalizedKeyword.isEmpty()) {
            wrapper.exists("SELECT 1 FROM subject s WHERE s.id = user_subject.subject_id "
                            + "AND (LOWER(s.name) LIKE LOWER(CONCAT('%', {0}, '%')) "
                            + "OR LOWER(s.name_cn) LIKE LOWER(CONCAT('%', {0}, '%')))",
                    normalizedKeyword);
        }
        boolean ascending = "asc".equalsIgnoreCase(order);
        switch (sort.toUpperCase()) {
            case "AIR_DATE" -> wrapper.orderBy(true, ascending,
                    "(SELECT s.air_date FROM subject s WHERE s.id = user_subject.subject_id)");
            case "RATING" -> wrapper.orderBy(true, ascending, "rating", "five_plus");
            case "RATED_AT" -> wrapper.orderBy(true, ascending, "rated_at");
            case "FINISHED_AT" -> wrapper.orderBy(true, ascending, "finished_at");
            default -> wrapper.orderBy(true, ascending, "created_at");
        }
        wrapper.orderByDesc("id");
        Page<UserSubjectEntity> result = userSubjectMapper.selectPage(new Page<>(page, size), wrapper);
        return new PageResult<>(toResponses(result.getRecords()), result.getTotal(), page, size);
    }

    public FootprintOverview overview() {
        Long userId = currentUserService.getCurrentUserId();
        long total = userSubjectMapper.selectCount(new LambdaQueryWrapper<UserSubjectEntity>()
                .eq(UserSubjectEntity::getUserId, userId));
        long collect = countByStatus(userId, FootprintStatus.COLLECT);
        long onHold = countByStatus(userId, FootprintStatus.ON_HOLD);
        return new FootprintOverview(total, collect, onHold);
    }

    @Transactional
    public FootprintResponse create(CreateFootprintRequest request) {
        Long userId = currentUserService.getCurrentUserId();
        SubjectEntity subject = subjectService.ensureSubject(request.bgmSubjectId());
        UserSubjectEntity duplicate = findByUserAndSubject(userId, subject.getId());
        if (duplicate != null) {
            throw new BusinessException(HttpStatus.CONFLICT, "这部番已经在足迹中", toResponse(duplicate));
        }
        UserSubjectEntity item = new UserSubjectEntity();
        item.setUserId(userId);
        item.setSubjectId(subject.getId());
        item.setStatus(request.status());
        item.setRating(request.rating());
        item.setFivePlus(normalizeFivePlus(request.rating(), request.fivePlus()));
        item.setComment(normalizeComment(request.comment()));
        item.setRatedAt(request.rating() == null ? null : LocalDateTime.now());
        item.setIsPublic(true);
        applyStatusRules(item);
        userSubjectMapper.insert(item);
        genreCache.lookup(subject.getBgmSubjectId());
        return toResponse(userSubjectMapper.selectById(item.getId()));
    }

    @Transactional
    public FootprintResponse update(long id, UpdateFootprintRequest request) {
        UserSubjectEntity item = findOwned(id);
        java.math.BigDecimal previousRating = item.getRating();
        item.setStatus(request.status());
        item.setRating(request.rating());
        // 5+ 是独立高分标记，不等于 11 分；低于五星或清除评分时自动取消。
        item.setFivePlus(normalizeFivePlus(request.rating(), request.fivePlus()));
        item.setComment(normalizeComment(request.comment()));
        if (!Objects.equals(previousRating, request.rating())) {
            item.setRatedAt(request.rating() == null ? null : LocalDateTime.now());
        }
        applyStatusRules(item);
        userSubjectMapper.updateById(item);
        return toResponse(userSubjectMapper.selectById(item.getId()));
    }

    public void delete(long id) {
        UserSubjectEntity item = findOwned(id);
        userSubjectMapper.deleteById(item.getId());
    }

    private void applyStatusRules(UserSubjectEntity item) {
        LocalDate today = LocalDate.now();
        if (item.getStatus() == FootprintStatus.COLLECT) {
            if (item.getFinishedAt() == null) {
                item.setFinishedAt(today);
            }
            if (item.getStartedAt() == null) {
                item.setStartedAt(today);
            }
        } else {
            item.setFinishedAt(null);
        }
    }

    private boolean normalizeFivePlus(java.math.BigDecimal rating, Boolean fivePlus) {
        if (rating != null && rating.remainder(new java.math.BigDecimal("0.5")).compareTo(java.math.BigDecimal.ZERO) != 0) {
            throw new BusinessException(HttpStatus.BAD_REQUEST, "评分必须以 0.5 分为一档");
        }
        return rating != null && rating.compareTo(java.math.BigDecimal.TEN) == 0 && Boolean.TRUE.equals(fivePlus);
    }

    private String normalizeComment(String comment) {
        if (comment == null || comment.isBlank()) {
            return null;
        }
        return comment.trim();
    }

    private UserSubjectEntity findOwned(long id) {
        UserSubjectEntity item = userSubjectMapper.selectById(id);
        if (item == null || !item.getUserId().equals(currentUserService.getCurrentUserId())) {
            throw new BusinessException(HttpStatus.NOT_FOUND, "足迹不存在");
        }
        return item;
    }

    private UserSubjectEntity findByUserAndSubject(Long userId, Long subjectId) {
        return userSubjectMapper.selectOne(new LambdaQueryWrapper<UserSubjectEntity>()
                .eq(UserSubjectEntity::getUserId, userId)
                .eq(UserSubjectEntity::getSubjectId, subjectId));
    }

    private long countByStatus(Long userId, FootprintStatus status) {
        return userSubjectMapper.selectCount(new LambdaQueryWrapper<UserSubjectEntity>()
                .eq(UserSubjectEntity::getUserId, userId)
                .eq(UserSubjectEntity::getStatus, status));
    }

    private FootprintResponse toResponse(UserSubjectEntity item) {
        SubjectEntity subject = subjectMapper.selectById(item.getSubjectId());
        return FootprintResponse.from(item, SubjectSummaryResponse.fromEntity(subject));
    }

    private List<FootprintResponse> toResponses(List<UserSubjectEntity> items) {
        if (items.isEmpty()) {
            return List.of();
        }
        Map<Long, SubjectEntity> subjects = subjectMapper.selectList(new LambdaQueryWrapper<SubjectEntity>()
                        .in(SubjectEntity::getId, items.stream().map(UserSubjectEntity::getSubjectId).toList()))
                .stream().collect(Collectors.toMap(SubjectEntity::getId, Function.identity()));
        return items.stream().map(item -> FootprintResponse.from(item,
                SubjectSummaryResponse.fromEntity(subjects.get(item.getSubjectId())))).toList();
    }
}
