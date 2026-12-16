package com.privatebgm.common;

import java.util.List;

public record PageResult<T>(List<T> records, long total, long page, long size, Boolean offline) {
    public PageResult(List<T> records, long total, long page, long size) {
        this(records, total, page, size, null);
    }
}
