package com.privatebgm.setup;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * 独立的 MySQL 初始化入口，由 Windows 初始化向导通过 Maven exec 插件调用。
 * 密码只从子进程环境变量读取，不出现在命令行参数或日志中。
 */
public final class DatabaseSetup {
    private static final Pattern SAFE_HOST = Pattern.compile("[A-Za-z0-9.-]+");
    private static final Pattern SAFE_DATABASE = Pattern.compile("[A-Za-z0-9_]+");

    private DatabaseSetup() {
    }

    public static void main(String[] args) {
        String host = requiredEnvironment("PRIVATEBGM_SETUP_DB_HOST");
        String port = requiredEnvironment("PRIVATEBGM_SETUP_DB_PORT");
        String database = environmentOrDefault("PRIVATEBGM_SETUP_DB_NAME", "privatebgm");
        String username = requiredEnvironment("DB_USERNAME");
        String password = environmentOrDefault("DB_PASSWORD", "");
        String schemaPath = requiredEnvironment("PRIVATEBGM_SETUP_SCHEMA");

        validateHost(host);
        validatePort(port);
        validateDatabase(database);
        List<String> statements = splitStatements(readSchema(Path.of(schemaPath)));
        if (statements.isEmpty()) {
            throw new IllegalArgumentException("数据库脚本为空：" + schemaPath);
        }

        String serverUrl = jdbcServerUrl(host, port);
        try {
            Class.forName("com.mysql.cj.jdbc.Driver");
            try (Connection connection = DriverManager.getConnection(serverUrl, username, password)) {
                for (String sql : statements) {
                    try (Statement statement = connection.createStatement()) {
                        statement.execute(sql);
                    }
                }
                verifySchema(connection, database);
            }
            System.out.println("MySQL 初始化完成：数据库 " + database + "，数据表 user、subject、user_subject 已就绪。");
        } catch (ClassNotFoundException error) {
            throw new IllegalStateException("未找到 MySQL JDBC 驱动，请先完成 Maven 依赖解析。", error);
        } catch (SQLException error) {
            throw new IllegalStateException("MySQL 初始化失败。请确认 MySQL 8 已启动、地址和账号正确，"
                    + "且账号有创建 privatebgm 数据库和数据表的权限。原始原因：" + error.getMessage(), error);
        }
    }

    static List<String> splitStatements(String schema) {
        List<String> statements = new ArrayList<>();
        for (String part : schema.split(";")) {
            String sql = part.trim();
            if (!sql.isEmpty()) {
                statements.add(sql);
            }
        }
        return statements;
    }

    static String jdbcServerUrl(String host, String port) {
        validateHost(host);
        validatePort(port);
        return "jdbc:mysql://" + host + ":" + port
                + "/?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai"
                + "&allowPublicKeyRetrieval=true&useSSL=false";
    }

    private static String readSchema(Path path) {
        try {
            return Files.readString(path);
        } catch (IOException error) {
            throw new IllegalStateException("无法读取数据库脚本：" + path, error);
        }
    }

    private static void verifySchema(Connection connection, String database) throws SQLException {
        try (Statement statement = connection.createStatement();
             ResultSet result = statement.executeQuery("SELECT COUNT(*) FROM information_schema.TABLES "
                     + "WHERE TABLE_SCHEMA = '" + database + "' "
                     + "AND TABLE_NAME IN ('user', 'subject', 'user_subject')")) {
            if (!result.next() || result.getInt(1) != 3) {
                throw new SQLException("初始化后未检测到完整的三张数据表。 ");
            }
        }
    }

    private static void validateHost(String host) {
        if (!SAFE_HOST.matcher(host).matches()) {
            throw new IllegalArgumentException("MySQL 地址只能包含字母、数字、点和连字符。 ");
        }
    }

    private static void validatePort(String port) {
        try {
            int value = Integer.parseInt(port);
            if (value < 1 || value > 65535) {
                throw new IllegalArgumentException("MySQL 端口必须在 1～65535 之间。 ");
            }
        } catch (NumberFormatException error) {
            throw new IllegalArgumentException("MySQL 端口必须是数字。 ", error);
        }
    }

    private static void validateDatabase(String database) {
        if (!SAFE_DATABASE.matcher(database).matches() || !"privatebgm".equals(database)) {
            throw new IllegalArgumentException("当前版本固定使用 privatebgm 数据库名。 ");
        }
    }

    private static String requiredEnvironment(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("缺少初始化环境变量：" + name);
        }
        return value.trim();
    }

    private static String environmentOrDefault(String name, String defaultValue) {
        String value = System.getenv(name);
        return value == null ? defaultValue : value;
    }
}
