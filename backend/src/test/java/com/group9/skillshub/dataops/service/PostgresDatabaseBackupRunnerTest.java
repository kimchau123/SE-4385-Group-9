package com.group9.skillshub.dataops.service;

import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PostgresDatabaseBackupRunnerTest {

    private static final String MISSING_EXECUTABLE = "skillshub-missing-postgres-tool";
    private static final Path ARCHIVE = Path.of("backup.dump");

    private final PostgresDatabaseBackupRunner runner =
            new PostgresDatabaseBackupRunner(MISSING_EXECUTABLE, MISSING_EXECUTABLE);

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {
            "postgresql://localhost/skillshub",
            "jdbc:mysql://localhost/skillshub",
            "jdbc:postgresql:///skillshub",
            "jdbc:postgresql://localhost",
            "jdbc:postgresql://localhost/",
            "jdbc:postgresql://localhost/skills/hub",
            "jdbc:postgresql://bad host/skillshub"})
    void rejectsInvalidJdbcUrlsBeforeRunningCommands(String jdbcUrl) {
        assertThrows(IllegalStateException.class,
                () -> runner.createBackup(jdbcUrl, "postgres", "secret", ARCHIVE));
        assertThrows(IllegalStateException.class,
                () -> runner.restoreBackup(jdbcUrl, "postgres", "secret", ARCHIVE));
    }

    @Test
    void reportsMissingPgDumpWithAndWithoutPassword() {
        assertMissingExecutable(
                () -> runner.createBackup("jdbc:postgresql://localhost:5433/skillshub", "postgres", "secret", ARCHIVE));
        assertMissingExecutable(
                () -> runner.createBackup("jdbc:postgresql://localhost/skillshub?sslmode=require", "postgres", "", ARCHIVE));
        assertMissingExecutable(
                () -> runner.createBackup("jdbc:postgresql://localhost/skillshub", "postgres", null, ARCHIVE));
    }

    @Test
    void reportsMissingPgRestore() {
        assertMissingExecutable(
                () -> runner.restoreBackup("jdbc:postgresql://localhost/skillshub", "postgres", "secret", ARCHIVE));
        assertMissingExecutable(() -> runner.validateBackup(ARCHIVE));
    }

    private void assertMissingExecutable(org.junit.jupiter.api.function.Executable action) {
        IllegalStateException exception = assertThrows(IllegalStateException.class, action);
        assertTrue(exception.getMessage().contains("could not be started"));
    }
}
