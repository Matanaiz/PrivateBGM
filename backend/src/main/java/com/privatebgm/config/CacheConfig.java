package com.privatebgm.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.cache.CacheManager;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.cache.support.SimpleCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;
import java.util.List;

@Configuration
public class CacheConfig {
    @Bean
    public CacheManager cacheManager() {
        SimpleCacheManager manager = new SimpleCacheManager();
        manager.setCaches(List.of(
                cache("discovery", 32, Duration.ofMinutes(30)),
                cache("bangumiSearch", 500, Duration.ofMinutes(10)),
                cache("bangumiSeasonMonth", 100, Duration.ofMinutes(30))
        ));
        return manager;
    }

    private CaffeineCache cache(String name, long size, Duration ttl) {
        return new CaffeineCache(name, Caffeine.newBuilder()
                .maximumSize(size)
                .expireAfterWrite(ttl)
                .build());
    }
}
