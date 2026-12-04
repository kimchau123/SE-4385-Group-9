package com.group9.skillshub.organizations.controller;

import java.util.List;
import java.util.Map;

import com.group9.skillshub.common.ApiExceptionHandler;
import com.group9.skillshub.common.ResourceNotFoundException;
import com.group9.skillshub.organizations.dto.OrganizationHierarchyDTO;
import com.group9.skillshub.organizations.dto.OrganizationPersonSkillDTO;
import com.group9.skillshub.organizations.dto.OrganizationSkillCapacityDTO;
import com.group9.skillshub.organizations.dto.OrganizationSkillDistributionDTO;
import com.group9.skillshub.organizations.model.Person;
import com.group9.skillshub.organizations.service.OrganizationService;
import com.group9.skillshub.security.SecurityConfig;
import com.group9.skillshub.skills.model.SkillProficiencyLevel;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(OrganizationController.class)
@Import({ApiExceptionHandler.class, SecurityConfig.class})
@WithMockUser
class OrganizationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private OrganizationService organizationService;

    @Test
    void returnsHierarchyAndSubtree() throws Exception {
        OrganizationHierarchyDTO exec = new OrganizationHierarchyDTO(1, "Exec", 100, "Eve", 3, List.of());
        when(organizationService.getOrganizationHierarchy()).thenReturn(List.of(exec));
        when(organizationService.getOrganizationSubtree(1)).thenReturn(exec);

        mockMvc.perform(get("/api/organizations/hierarchy"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].organizationName").value("Exec"));
        mockMvc.perform(get("/api/organizations/1/hierarchy"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.organizationID").value(1));
    }

    @Test
    void returnsDirectOrWholeSubtreeMembers() throws Exception {
        when(organizationService.getOrganizationMembers(7)).thenReturn(List.of(person(1, "Ann")));
        when(organizationService.getOrganizationMembersIncludingSubOrganizations(7))
                .thenReturn(List.of(person(1, "Ann"), person(2, "Bob")));

        mockMvc.perform(get("/api/organizations/7/members"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(get("/api/organizations/7/members").param("includeSubOrganizations", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void returnsNotFoundForUnknownOrganization() throws Exception {
        when(organizationService.getOrganizationMembers(404))
                .thenThrow(new ResourceNotFoundException("Organization 404 was not found"));

        mockMvc.perform(get("/api/organizations/404/members"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    void returnsPersonAndTheirSkills() throws Exception {
        when(organizationService.getPersonById(1)).thenReturn(person(1, "Ann"));
        when(organizationService.getPersonSkillDetails(1)).thenReturn(List.of(
                new OrganizationPersonSkillDTO(1, 10, "Java", 4, "Advanced", "APPROVED")));

        mockMvc.perform(get("/api/organizations/persons/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.personName").value("Ann"));
        mockMvc.perform(get("/api/organizations/persons/1/skills"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].skillName").value("Java"));
    }

    @Test
    void returnsSkillSummaryDistributionAndFilteredMembers() throws Exception {
        List<OrganizationSkillDistributionDTO> skills = List.of(new OrganizationSkillDistributionDTO(10, "Java", 3));
        when(organizationService.getSkillSummary(7)).thenReturn(skills);
        when(organizationService.getSkillDistribution(7, 10, 4)).thenReturn(skills);
        when(organizationService.filterOrganizationMembers(7, 10, null)).thenReturn(List.of(person(1, "Ann")));

        mockMvc.perform(get("/api/organizations/7/skills-summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].employeeCount").value(3));
        mockMvc.perform(get("/api/organizations/7/skills-distribution")
                        .param("skillId", "10").param("proficiencyLevelId", "4"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].skillName").value("Java"));
        mockMvc.perform(get("/api/organizations/7/members/filter").param("skillId", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].personName").value("Ann"));
        verify(organizationService).filterOrganizationMembers(7, 10, null);
    }

    @Test
    void returnsProficiencyLevelsAndSkillCapacity() throws Exception {
        SkillProficiencyLevel beginner = new SkillProficiencyLevel();
        beginner.setSkillProficiencyLevelId(1);
        beginner.setSkillProficiencyLevelName("Beginner");
        OrganizationSkillCapacityDTO capacity = new OrganizationSkillCapacityDTO(3, 2, 1, 2, 66.67, Map.of("Beginner", 2L));
        when(organizationService.getProficiencyLevels()).thenReturn(List.of(beginner));
        when(organizationService.getSkillCapacity(7)).thenReturn(capacity);
        when(organizationService.getOverallSkillCapacity()).thenReturn(capacity);

        mockMvc.perform(get("/api/organizations/proficiency-levels"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].skillProficiencyLevelName").value("Beginner"));
        mockMvc.perform(get("/api/organizations/7/skills-capacity"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.employeesWithSkills").value(2));
        mockMvc.perform(get("/api/organizations/skills-capacity"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalEmployees").value(3));
    }

    private Person person(int id, String name) {
        Person person = new Person();
        person.setPersonId(id);
        person.setPersonName(name);
        return person;
    }
}
