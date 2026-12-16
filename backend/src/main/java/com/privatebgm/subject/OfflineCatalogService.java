package com.privatebgm.subject;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Component
public class OfflineCatalogService {
    private final List<CatalogEntry> entries;

    public OfflineCatalogService(ObjectMapper objectMapper,
                                 @Value("classpath:offline/catalog.json") Resource catalogResource) {
        try (InputStream input = catalogResource.getInputStream()) {
            CatalogSnapshot snapshot = objectMapper.readValue(input, new TypeReference<>() { });
            if (snapshot == null || snapshot.source() == null || snapshot.source().isBlank()
                    || snapshot.syncedAt() == null || snapshot.syncedAt().isBlank()) {
                throw new IllegalStateException("离线快照必须注明 source 和 syncedAt");
            }
            List<CatalogEntry> subjects = snapshot.subjects() == null ? List.of() : snapshot.subjects();
            Set<Long> ids = new HashSet<>();
            for (CatalogEntry entry : subjects) {
                if (entry == null || entry.bgmSubjectId() == null || entry.bgmSubjectId() <= 0
                        || entry.name() == null || entry.name().isBlank() || !ids.add(entry.bgmSubjectId())) {
                    throw new IllegalStateException("离线快照包含无效或重复的 Bangumi 条目");
                }
            }
            this.entries = List.copyOf(subjects);
        } catch (IOException exception) {
            throw new IllegalStateException("无法读取离线快照", exception);
        }
    }

    public List<CatalogEntry> entries() {
        return entries;
    }

    public Optional<CatalogEntry> findById(long bgmId) {
        return entries.stream().filter(entry -> entry.bgmSubjectId() == bgmId).findFirst();
    }

    public record CatalogSnapshot(String source, String syncedAt, List<CatalogEntry> subjects) {
    }

    public record CatalogEntry(Long bgmSubjectId, String name, String nameCn, String coverUrl,
                               String airDate, Integer epsCount, String summary, BigDecimal ratingScore) {
    }
}
