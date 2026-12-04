package com.group9.skillshub.projects.model;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class ProjectCompositeIdsTest {

    @Test
    void projectSkillRequiredIdsWithSameValuesAreEqual() {
        ProjectSkillRequiredId id = new ProjectSkillRequiredId(1, 10, 3);

        assertEquals(id, id);
        assertEquals(id, new ProjectSkillRequiredId(1, 10, 3));
        assertEquals(id.hashCode(), new ProjectSkillRequiredId(1, 10, 3).hashCode());
    }

    @Test
    void projectSkillRequiredIdsWithDifferentValuesAreNotEqual() {
        ProjectSkillRequiredId id = new ProjectSkillRequiredId(1, 10, 3);

        assertNotEquals(id, new ProjectSkillRequiredId(2, 10, 3));
        assertNotEquals(id, new ProjectSkillRequiredId(1, 11, 3));
        assertNotEquals(id, new ProjectSkillRequiredId(1, 10, 4));
        assertNotEquals(id, null);
        assertNotEquals(id, "1-10-3");
    }

    @Test
    void personProjectAssignmentIdsWithSameValuesAreEqual() {
        PersonProjectAssignmentId id = new PersonProjectAssignmentId(1, 5);

        assertEquals(id, id);
        assertEquals(id, new PersonProjectAssignmentId(1, 5));
        assertEquals(id.hashCode(), new PersonProjectAssignmentId(1, 5).hashCode());
    }

    @Test
    void personProjectAssignmentIdsWithDifferentValuesAreNotEqual() {
        PersonProjectAssignmentId id = new PersonProjectAssignmentId(1, 5);

        assertNotEquals(id, new PersonProjectAssignmentId(2, 5));
        assertNotEquals(id, new PersonProjectAssignmentId(1, 6));
        assertNotEquals(id, null);
        assertNotEquals(id, "1-5");
    }
}
