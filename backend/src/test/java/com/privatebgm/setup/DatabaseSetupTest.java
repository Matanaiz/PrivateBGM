package com.privatebgm.setup;

import org.junit.jupiter.api.Test;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class DatabaseSetupTest {
    @Test
    void splitsTheRealSchemaWithoutExecutingAnyDataChanges() throws Exception {
        String schema = Files.readString(Path.of("src/main/resources/db/schema.sql"));

        List<String> statements = DatabaseSetup.splitStatements(schema);

        assertThat(statements).hasSize(5);
        assertThat(statements.get(0)).startsWith("CREATE DATABASE IF NOT EXISTS privatebgm");
        assertThat(statements.get(1)).isEqualTo("USE privatebgm");
        assertThat(statements.subList(2, 5)).allMatch(sql -> sql.startsWith("CREATE TABLE IF NOT EXISTS"));
        assertThat(statements).noneMatch(sql -> sql.contains("DROP ") || sql.contains("DELETE ")
                || sql.contains("TRUNCATE ") || sql.contains("INSERT "));
    }

    @Test
    void buildsServerUrlWithoutDatabaseOrCredentials() {
        assertThat(DatabaseSetup.jdbcServerUrl("127.0.0.1", "3306"))
                .startsWith("jdbc:mysql://127.0.0.1:3306/?")
                .doesNotContain("root", "password=", "/privatebgm?");
    }

    @Test
    void rejectsUnsafeConnectionParts() {
        assertThatIllegalArgumentException().isThrownBy(() -> DatabaseSetup.jdbcServerUrl("localhost/evil", "3306"));
        assertThatIllegalArgumentException().isThrownBy(() -> DatabaseSetup.jdbcServerUrl("localhost", "not-a-port"));
        assertThatIllegalArgumentException().isThrownBy(() -> DatabaseSetup.jdbcServerUrl("localhost", "70000"));
    }
}
