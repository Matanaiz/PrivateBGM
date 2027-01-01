package com.privatebgm.stats;

import com.privatebgm.bangumi.Genres;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.privatebgm.bangumi.BangumiClient;
import jakarta.annotation.PreDestroy;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

@Component
public class GenreCache {
    private static final org.slf4j.Logger LOG = LoggerFactory.getLogger(GenreCache.class);
    private static final int VERSION = 2;
    private record Snapshot(int version, Map<Long,List<String>> entries) {}
    private final Map<Long,List<String>> saved = new ConcurrentHashMap<>();
    private final Set<Long> queued = ConcurrentHashMap.newKeySet();
    private final Map<Long,Long> retryAfter = new ConcurrentHashMap<>();
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final ObjectMapper json;
    private final BangumiClient client;
    private final Path file;
    private final boolean offline;

    public GenreCache(ObjectMapper json, BangumiClient client,
                      @Value("${app.genre-cache:${user.home}/.privatebgm/subject-tags.json}") String path,
                      @Value("${app.bangumi.mode:AUTO}") String mode) {
        this.json = json;
        this.client = client;
        file = Path.of(path).toAbsolutePath();
        offline = "OFFLINE".equalsIgnoreCase(mode.trim());
        if (Files.exists(file)) {
            try {
                // Old lists lack vote counts. Re-fetch them lazily instead of guessing weights.
                var tree = json.readTree(file.toFile());
                if (tree.path("version").asInt() == VERSION) {
                    var snapshot = json.treeToValue(tree, Snapshot.class);
                    snapshot.entries().forEach((id, tags) -> {
                        if (tags != null && tags.size() <= 3 && Genres.ALL.containsAll(tags))
                            saved.put(id, tags);
                    });
                }
            } catch (IOException | RuntimeException e) {
                LOG.warn("无法读取标签缓存，尝试备份后重建", e);
                try {
                    Files.copy(file, file.resolveSibling(file.getFileName() + ".bak-" + System.currentTimeMillis()));
                } catch (IOException ex) {
                    LOG.warn("无法备份标签缓存", ex);
                }
            }
        }
    }

    public record Result(List<String> tags, boolean pending) {}

    public Result lookup(long id) {
        var tags = saved.get(id);
        if (tags != null) return new Result(tags, false);
        if (offline || retryAfter.getOrDefault(id, 0L) > System.currentTimeMillis())
            return new Result(null, false);
        if (queued.add(id)) worker.execute(() -> fill(id));
        return new Result(null, true);
    }

    private void fill(long id) {
        try {
            var tags = Genres.core(client.genres(id));
            saved.put(id, tags);
            retryAfter.remove(id);
            persist();
        } catch (RuntimeException e) {
            retryAfter.put(id, System.currentTimeMillis() + 300000);
            LOG.warn("条目 {} 标签暂时不可用：{}", id, e.getMessage());
        } catch (IOException e) {
            LOG.warn("标签仅保存在内存中", e);
        } finally {
            queued.remove(id);
        }
    }

    // Only the single worker writes. Never replace a valid cache with partial JSON.
    private void persist() throws IOException {
        Files.createDirectories(file.getParent());
        Path tmp = Files.createTempFile(file.getParent(), "tags-", ".tmp");
        try {
            json.writeValue(tmp.toFile(), new Snapshot(VERSION, saved));
            try {
                Files.move(tmp, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    @PreDestroy
    void close() {
        worker.shutdownNow();
    }
}
