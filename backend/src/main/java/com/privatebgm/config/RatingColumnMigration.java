package com.privatebgm.config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** 将既有 MySQL 整数评分列原地升级为半分档，保留全部既有评分值。 */
@Component
public class RatingColumnMigration implements ApplicationRunner {
    private final JdbcTemplate jdbcTemplate;

    public RatingColumnMigration(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        String product = jdbcTemplate.execute((org.springframework.jdbc.core.ConnectionCallback<String>)
                connection -> connection.getMetaData().getDatabaseProductName());
        if (product == null || !product.toLowerCase().contains("mysql")) {
            return;
        }
        String columnType = jdbcTemplate.queryForObject("""
                SELECT DATA_TYPE FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'user_subject' AND COLUMN_NAME = 'rating'
                """, String.class);
        if (columnType != null && !"decimal".equalsIgnoreCase(columnType)) {
            jdbcTemplate.execute("ALTER TABLE user_subject MODIFY rating DECIMAL(3,1) NULL");
        }
    }
}
