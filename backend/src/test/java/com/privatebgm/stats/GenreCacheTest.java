package com.privatebgm.stats;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.privatebgm.bangumi.BangumiClient;
import com.privatebgm.bangumi.Genres;
import com.privatebgm.bangumi.Genres.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.util.List;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GenreCacheTest {
    @Test
    void ranksOnlySupportedTagsAndAppliesRelativeCutoff() {
        assertEquals(16, Genres.ALL.stream().distinct().count());
        assertEquals(List.of("奇幻","治愈"), Genres.core(List.of(new Tag("治愈", 20),
                new Tag("音乐", 19), new Tag("奇幻", 100), new Tag("漫画改", 2000))));
        assertEquals(List.of("治愈","奇幻","异世界"), Genres.core(List.of(new Tag("奇幻", 6600),
                new Tag("治愈", 8280), new Tag("异世界", 2599), new Tag("战斗", 2000))));
        assertTrue(Genres.core(List.of(new Tag("TV", 500), new Tag("校园", 0))).isEmpty());
    }

    @Test
    void filtersTagsDeduplicatesAndReusesTheFileOffline(@TempDir Path dir) {
        String file = dir.resolve("subject-tags.json").toString();
        var client = mock(BangumiClient.class);
        when(client.genres(42)).thenReturn(List.of(new Tag("2024", 1000),
                new Tag("恋爱", 100), new Tag("爱情", 90), new Tag("漫画改", 700), new Tag("校园", 20)));
        var cache = new GenreCache(new ObjectMapper(), client, file, "AUTO");
        try {
            cache.lookup(42);
            cache.lookup(42);
            await().until(() -> new java.io.File(file).isFile());
            verify(client, times(1)).genres(42);
        } finally {
            cache.close();
        }
        var offline = new GenreCache(new ObjectMapper(), client, file, "OFFLINE");
        try {
            assertEquals(List.of("恋爱","校园"), offline.lookup(42).tags());
            assertFalse(offline.lookup(42).pending());
            assertNull(offline.lookup(43).tags());
            verifyNoMoreInteractions(client);
        } finally {
            offline.close();
        }
    }
}
