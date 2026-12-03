package com.group9.skillshub.inventory.model;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class PersonSkillIdTest {

    @Test
    void idsWithSameValuesAreEqual() {
        PersonSkillId id = new PersonSkillId(1, 10);

        assertEquals(id, id);
        assertEquals(id, new PersonSkillId(1, 10));
        assertEquals(id.hashCode(), new PersonSkillId(1, 10).hashCode());
    }

    @Test
    void idsWithDifferentValuesAreNotEqual() {
        PersonSkillId id = new PersonSkillId(1, 10);

        assertNotEquals(id, new PersonSkillId(2, 10));
        assertNotEquals(id, new PersonSkillId(1, 11));
        assertNotEquals(id, null);
        assertNotEquals(id, "1-10");
    }
}
