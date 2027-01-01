package com.privatebgm.bangumi;

import com.privatebgm.common.BusinessException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

@Component
public class BangumiClient {
    private static final Logger log = LoggerFactory.getLogger(BangumiClient.class);
    private static final int MAX_RETRIES = 3;
    private final RestClient restClient;

    public BangumiClient(RestClient.Builder builder,
                         @Value("${app.bangumi.base-url}") String baseUrl,
                         @Value("${app.bangumi.user-agent}") String userAgent,
                         @Value("${app.bangumi.connect-timeout-ms:5000}") int connectTimeout,
                         @Value("${app.bangumi.read-timeout-ms:12000}") int readTimeout) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofMillis(connectTimeout));
        requestFactory.setReadTimeout(Duration.ofMillis(readTimeout));
        this.restClient = builder.requestFactory(requestFactory)
                .baseUrl(baseUrl)
                .defaultHeader("User-Agent", userAgent)
                .defaultHeader("Accept", "application/json")
                .build();
    }

    @Cacheable(cacheNames = "bangumiSearch", key = "#criteria")
    public BangumiModels.PagedSubject search(SearchCriteria criteria) {
        Map<String, Object> filter = new LinkedHashMap<>();
        filter.put("type", List.of(2));
        filter.put("nsfw", false);
        if (criteria.year() != null) {
            filter.put("air_date", dateRange(criteria.year(), criteria.quarter()));
        }
        Map<String, Object> body = Map.of("keyword", criteria.keyword(), "sort", "match", "filter", filter);
        return withRetry(() -> restClient.post()
                .uri(uri -> uri.path("/v0/search/subjects")
                        .queryParam("limit", criteria.limit())
                        .queryParam("offset", criteria.offset()).build())
                .body(body)
                .retrieve().body(BangumiModels.PagedSubject.class));
    }

    @Cacheable(cacheNames = "bangumiSeasonMonth", key = "#year + '-' + #month")
    public List<BangumiModels.Subject> browseMonth(int year, int month) {
        BangumiModels.PagedSubject result = withRetry(() -> restClient.get()
                .uri(uri -> uri.path("/v0/subjects")
                        .queryParam("type", 2)
                        .queryParam("sort", "rank")
                        .queryParam("year", year)
                        .queryParam("month", month)
                        .queryParam("limit", 100)
                        .queryParam("offset", 0).build())
                .retrieve().body(BangumiModels.PagedSubject.class));
        return result == null ? List.of() : result.safeData();
    }

    public List<BangumiModels.Subject> getSeason(int year, int quarter) {
        Map<Long, BangumiModels.Subject> merged = new LinkedHashMap<>();
        for (int month = (quarter - 1) * 3 + 1; month <= (quarter - 1) * 3 + 3; month++) {
            browseMonth(year, month).forEach(subject -> merged.putIfAbsent(subject.id(), subject));
        }
        return merged.values().stream()
                .sorted(Comparator.comparing(BangumiModels.Subject::rank,
                        Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    public BangumiModels.Subject getSubject(long bgmId) {
        return withRetry(() -> restClient.get().uri("/v0/subjects/{id}", bgmId)
                .retrieve().body(BangumiModels.Subject.class));
    }

    @Cacheable(cacheNames = "discovery", key = "'heat:' + #tag", sync = true)
    public List<BangumiModels.Subject> popular(String tag) {
        Map<String, Object> filter = new LinkedHashMap<>();
        filter.put("type", List.of(2));
        filter.put("nsfw", false);
        if (!tag.isBlank()) filter.put("tag", List.of(tag));
        int limit = tag.isBlank() ? 10 : 50;
        var result = withRetry(() -> restClient.post().uri("/v0/search/subjects?limit={limit}&offset=0", limit)
                .body(Map.of("keyword", "", "sort", "heat", "filter", filter))
                .retrieve().body(BangumiModels.PagedSubject.class));
        if (result == null) return List.of();
        return result.safeData().stream()
                .filter(subject -> tag.isBlank() || Genres.core(subject.tags()).contains(tag))
                .limit(10).toList();
    }

    public record Broadcast(Weekday weekday, List<BangumiModels.Subject> items) {}
    public record Weekday(int id) {}

    @Cacheable(cacheNames = "discovery", key = "'calendar'", sync = true)
    public List<Broadcast> calendar() {
        Broadcast[] days = withRetry(() -> restClient.get().uri("/calendar")
                .retrieve().body(Broadcast[].class));
        return days == null ? List.of() : List.of(days);
    }

    public record Metadata(List<Genres.Tag> tags) {}

    public List<Genres.Tag> genres(long id) {
        Metadata data = withRetry(() -> restClient.get().uri("/v0/subjects/{id}", id)
                .retrieve().body(Metadata.class));
        if (data == null || data.tags() == null) throw new IllegalStateException("缺少标签数据");
        return data.tags();
    }

    private List<String> dateRange(int year, Integer quarter) {
        if (quarter == null) {
            return List.of(">=" + year + "-01-01", "<" + (year + 1) + "-01-01");
        }
        int startMonth = (quarter - 1) * 3 + 1;
        int endYear = quarter == 4 ? year + 1 : year;
        int endMonth = quarter == 4 ? 1 : startMonth + 3;
        return List.of(">=" + year + "-%02d-01".formatted(startMonth),
                "<" + endYear + "-%02d-01".formatted(endMonth));
    }

    private <T> T withRetry(Supplier<T> request) {
        for (int retry = 0; retry <= MAX_RETRIES; retry++) {
            try {
                return request.get();
            } catch (RestClientResponseException exception) {
                if (exception.getStatusCode().value() == 429 && retry < MAX_RETRIES) {
                    // Bangumi 429：按 250ms、500ms、1000ms 指数退避，最多额外重试 3 次。
                    backoff(250L * (1L << retry));
                    continue;
                }
                if (exception.getStatusCode().value() == 429) {
                    throw new BusinessException(HttpStatus.TOO_MANY_REQUESTS, "搜索太频繁，请稍后再试");
                }
                if (exception.getStatusCode().value() == 404) {
                    throw new BusinessException(HttpStatus.NOT_FOUND, "Bangumi 条目不存在");
                }
                log.warn("Bangumi 请求失败，HTTP {}", exception.getStatusCode().value());
                throw new BusinessException(HttpStatus.BAD_GATEWAY, "暂时无法获取 Bangumi 数据，请稍后再试");
            } catch (RuntimeException exception) {
                if (exception instanceof BusinessException businessException) {
                    throw businessException;
                }
                log.warn("Bangumi 网络请求异常：{}", exception.getClass().getSimpleName());
                throw new BusinessException(HttpStatus.BAD_GATEWAY, "Bangumi 连接失败，请开启 VPN 后重试");
            }
        }
        throw new IllegalStateException("unreachable");
    }

    private void backoff(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new BusinessException(HttpStatus.BAD_GATEWAY, "Bangumi 请求已中断");
        }
    }

    public record SearchCriteria(String keyword, Integer year, Integer quarter, int limit, int offset) {
    }
}
