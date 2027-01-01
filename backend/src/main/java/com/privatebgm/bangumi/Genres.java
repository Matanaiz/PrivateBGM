package com.privatebgm.bangumi;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public final class Genres {
    private Genres() {}

    public static final List<String> ALL = List.of(
            "恋爱", "校园", "战斗", "奇幻", "治愈", "科幻", "冒险", "悬疑",
            "日常", "搞笑", "热血", "推理", "音乐", "运动", "机战", "异世界");

    public record Tag(String name, int count) {}

    public static List<String> core(List<Tag> tags) {
        if (tags == null) return List.of();
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (Tag tag : tags) {
            if (tag == null || tag.name() == null || tag.count() <= 0) continue;
            String name = "爱情".equals(tag.name()) ? "恋爱" : tag.name();
            // Aliases can overlap, so never add their counts together.
            if (ALL.contains(name)) counts.merge(name, tag.count(), Math::max);
        }
        int max = counts.values().stream().max(Comparator.naturalOrder()).orElse(0);
        return counts.entrySet().stream()
                .filter(e -> 5L * e.getValue() >= max)
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .limit(3).map(Map.Entry::getKey).toList();
    }
}
