package com.group9.skillshub.organizations.service;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import org.mockito.junit.jupiter.MockitoExtension;

import com.group9.skillshub.common.ResourceNotFoundException;
import com.group9.skillshub.organizations.dto.OrganizationHierarchyDTO;
import com.group9.skillshub.organizations.model.Organization;
import com.group9.skillshub.organizations.model.Person;
import com.group9.skillshub.organizations.repository.OrganizationRepository;
import com.group9.skillshub.organizations.repository.PersonRepository;
import com.group9.skillshub.inventory.repository.PersonSkillRepository;
import com.group9.skillshub.skills.repository.SkillRepository;
import com.group9.skillshub.skills.repository.SkillProficiencyLevelRepository;
import com.group9.skillshub.inventory.model.PersonSkill;
import com.group9.skillshub.organizations.dto.OrganizationPersonSkillDTO;
import com.group9.skillshub.organizations.dto.OrganizationSkillCapacityDTO;
import com.group9.skillshub.organizations.dto.OrganizationSkillDistributionDTO;
import com.group9.skillshub.projects.model.ApprovalStatus;
import com.group9.skillshub.skills.model.Skill;
import com.group9.skillshub.skills.model.SkillProficiencyLevel;

@ExtendWith(MockitoExtension.class)
class OrganizationServiceImplTest {

    @Mock
    private OrganizationRepository organizationRepository;

    @Mock
    private PersonRepository personRepository;

    @Mock 
    private PersonSkillRepository personSkillRepository;

    @Mock 
    private SkillRepository skillRepository;
    
    @Mock 
    private SkillProficiencyLevelRepository skillProficiencyLevelRepository;

    @Captor
    private ArgumentCaptor<Collection<Integer>> orgIdsCaptor;

    private OrganizationServiceImpl service;

    @BeforeEach
    void setUp() {
        service = new OrganizationServiceImpl(organizationRepository, personRepository, personSkillRepository, skillRepository, skillProficiencyLevelRepository);
    }

    @Test
    void getOrganizationHierarchyNestsOrganizationsUnderTheirManagersOrganization() {
        stubCompanyStructure();

        List<OrganizationHierarchyDTO> roots = service.getOrganizationHierarchy();

        assertEquals(1, roots.size());
        OrganizationHierarchyDTO exec = roots.get(0);
        assertEquals("Exec", exec.organizationName());
        assertEquals(List.of("Engineering", "Sales"),
                exec.children().stream().map(OrganizationHierarchyDTO::organizationName).toList());
        OrganizationHierarchyDTO engineering = exec.children().get(0);
        assertEquals(1, engineering.children().size());
        assertEquals("Data", engineering.children().get(0).organizationName());
        assertTrue(engineering.children().get(0).children().isEmpty());
    }

    @Test
    void getOrganizationHierarchyIncludesManagerAndMemberCount() {
        stubCompanyStructure();

        OrganizationHierarchyDTO exec = service.getOrganizationHierarchy().get(0);

        assertEquals(100, exec.managerPersonId());
        assertEquals("Eve Exec", exec.managerName());
        assertEquals(3, exec.memberCount());
    }

    @Test
    void getOrganizationHierarchyReportsZeroMembersForEmptyOrganization() {
        when(organizationRepository.findAll()).thenReturn(List.of(org(1, "Empty", null)));
        when(personRepository.findAll()).thenReturn(List.of());

        OrganizationHierarchyDTO node = service.getOrganizationHierarchy().get(0);

        assertEquals(0, node.memberCount());
        assertNull(node.managerPersonId());
        assertNull(node.managerName());
    }

    @Test
    void getOrganizationHierarchyReturnsEmptyListWhenNoOrganizationsExist() {
        when(organizationRepository.findAll()).thenReturn(List.of());
        when(personRepository.findAll()).thenReturn(List.of());

        assertTrue(service.getOrganizationHierarchy().isEmpty());
    }

    @Test
    void getOrganizationHierarchyReturnsUnrelatedRootsSortedByName() {
        when(organizationRepository.findAll()).thenReturn(List.of(
                org(1, "zeta", null), org(2, "Alpha", null), org(3, "Mid", null)));
        when(personRepository.findAll()).thenReturn(List.of());

        List<OrganizationHierarchyDTO> roots = service.getOrganizationHierarchy();

        assertEquals(List.of("Alpha", "Mid", "zeta"),
                roots.stream().map(OrganizationHierarchyDTO::organizationName).toList());
    }

    @Test
    void getOrganizationHierarchyTreatsSelfManagedOrganizationAsRoot() {
        when(organizationRepository.findAll()).thenReturn(List.of(org(1, "Exec", 100)));
        when(personRepository.findAll()).thenReturn(List.of(person(100, "Eve Exec", 1)));

        List<OrganizationHierarchyDTO> roots = service.getOrganizationHierarchy();

        assertEquals(1, roots.size());
        assertTrue(roots.get(0).children().isEmpty());
    }

    @Test
    void getOrganizationHierarchyTreatsUnknownManagerAsRootWithoutManagerName() {
        when(organizationRepository.findAll()).thenReturn(List.of(org(1, "Orphan", 999)));
        when(personRepository.findAll()).thenReturn(List.of());

        OrganizationHierarchyDTO node = service.getOrganizationHierarchy().get(0);

        assertEquals(999, node.managerPersonId());
        assertNull(node.managerName());
    }

    @Test
    void getOrganizationHierarchyTreatsManagerInMissingOrganizationAsRoot() {
        when(organizationRepository.findAll()).thenReturn(List.of(org(1, "Lonely", 100)));
        when(personRepository.findAll()).thenReturn(List.of(person(100, "Nomad", 77)));

        List<OrganizationHierarchyDTO> roots = service.getOrganizationHierarchy();

        assertEquals(1, roots.size());
        assertEquals("Lonely", roots.get(0).organizationName());
    }

    @Test
    void getOrganizationHierarchyDoesNotDropOrganizationsInAManagementCycle() {
        // Alpha and Beta managers report to each other.
        when(organizationRepository.findAll()).thenReturn(List.of(
                org(1, "Alpha", 10),
                org(2, "Beta", 20)));

        when(personRepository.findAll()).thenReturn(List.of(
                person(10, "Alpha Manager", 1, 20),
                person(20, "Beta Manager", 2, 10)));

        List<OrganizationHierarchyDTO> roots = service.getOrganizationHierarchy();

        assertEquals(1, roots.size());
        assertEquals("Alpha", roots.get(0).organizationName());
        assertEquals(1, roots.get(0).children().size());
        assertEquals("Beta", roots.get(0).children().get(0).organizationName());
        assertTrue(roots.get(0).children().get(0).children().isEmpty());
    }

    @Test
    void getOrganizationSubtreeReturnsOnlyTheRequestedBranch() {
        stubCompanyStructure();

        OrganizationHierarchyDTO engineering = service.getOrganizationSubtree(2);

        assertEquals("Engineering", engineering.organizationName());
        assertEquals(1, engineering.children().size());
        assertEquals("Data", engineering.children().get(0).organizationName());
    }

    @Test
    void getOrganizationSubtreeReturnsNotFoundWhenOrganizationDoesNotExist() {
        stubCompanyStructure();

        assertThrows(ResourceNotFoundException.class, () -> service.getOrganizationSubtree(404));
    }

    @Test
    void getOrganizationMembersReturnsMembersSortedByNameIgnoringCase() {
        when(organizationRepository.existsById(7)).thenReturn(true);
        when(personRepository.findByMemberOfOrganizationId(7)).thenReturn(List.of(
                person(1, "Zed", 7), person(2, "ann", 7), person(3, "Bob", 7)));

        List<Person> members = service.getOrganizationMembers(7);

        assertEquals(List.of("ann", "Bob", "Zed"), names(members));
    }

    @Test
    void getOrganizationMembersReturnsNotFoundWhenOrganizationDoesNotExist() {
        when(organizationRepository.existsById(404)).thenReturn(false);

        assertThrows(ResourceNotFoundException.class, () -> service.getOrganizationMembers(404));
        verify(personRepository, never()).findByMemberOfOrganizationId(404);
    }

    @Test
    void getOrganizationMembersIncludingSubOrganizationsQueriesWholeSubtree() {
        stubCompanyStructure();
        when(personRepository.findByMemberOfOrganizationIdIn(orgIdsCaptor.capture())).thenReturn(List.of(
                person(105, "Fay Dev", 3), person(102, "Dan Data", 2)));

        List<Person> members = service.getOrganizationMembersIncludingSubOrganizations(2);

        assertEquals(Set.of(2, 3), Set.copyOf(orgIdsCaptor.getValue()));
        assertEquals(List.of("Dan Data", "Fay Dev"), names(members));
    }

    @Test
    void getOrganizationMembersIncludingSubOrganizationsForLeafQueriesOnlyThatOrganization() {
        stubCompanyStructure();
        when(personRepository.findByMemberOfOrganizationIdIn(orgIdsCaptor.capture())).thenReturn(List.of());

        service.getOrganizationMembersIncludingSubOrganizations(3);

        assertEquals(Set.of(3), Set.copyOf(orgIdsCaptor.getValue()));
    }

    @Test
    void getOrganizationMembersIncludingSubOrganizationsReturnsNotFoundWhenOrganizationDoesNotExist() {
        stubCompanyStructure();

        assertThrows(ResourceNotFoundException.class,
                () -> service.getOrganizationMembersIncludingSubOrganizations(404));
        verify(personRepository, never()).findByMemberOfOrganizationIdIn(org.mockito.ArgumentMatchers.anyCollection());
    }

    @Test
    void getPersonSkillDetailsReturnsOnlyApprovedSkillsWithNames() {
        when(personRepository.existsById(1)).thenReturn(true);
        when(personSkillRepository.findByPersonId(1)).thenReturn(List.of(
                personSkill(1, 10, 4, ApprovalStatus.APPROVED),
                personSkill(1, 11, 2, ApprovalStatus.REQUESTED)));
        when(skillRepository.findById(10)).thenReturn(Optional.of(skill(10, "Java")));
        when(skillProficiencyLevelRepository.findById(4)).thenReturn(Optional.of(level(4, "Advanced")));

        List<OrganizationPersonSkillDTO> skills = service.getPersonSkillDetails(1);

        assertEquals(1, skills.size());
        assertEquals("Java", skills.get(0).skillName());
        assertEquals("Advanced", skills.get(0).skillProficiencyLevelName());
        assertEquals("APPROVED", skills.get(0).status());
    }

    @Test
    void getPersonSkillDetailsReturnsNotFoundForUnknownPerson() {
        when(personRepository.existsById(404)).thenReturn(false);

        assertThrows(ResourceNotFoundException.class, () -> service.getPersonSkillDetails(404));
        verify(personSkillRepository, never()).findByPersonId(404);
    }

    @Test
    void getPersonSkillDetailsReturnsNotFoundWhenSkillIsMissing() {
        when(personRepository.existsById(1)).thenReturn(true);
        when(personSkillRepository.findByPersonId(1)).thenReturn(List.of(
                personSkill(1, 99, 4, ApprovalStatus.APPROVED)));
        when(skillRepository.findById(99)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> service.getPersonSkillDetails(1));
    }

    @Test
    void getSkillSummaryCountsEmployeesPerSkillSortedByCount() {
        stubMembers(7, person(1, "Ann", 7), person(2, "Bob", 7), person(3, "Cal", 7));
        when(personSkillRepository.findByPersonIdInAndStatus(anyCollection(), eq(ApprovalStatus.APPROVED)))
                .thenReturn(List.of(
                        personSkill(1, 10, 3, ApprovalStatus.APPROVED),
                        personSkill(2, 10, 3, ApprovalStatus.APPROVED),
                        personSkill(3, 10, 2, ApprovalStatus.APPROVED),
                        personSkill(1, 11, 4, ApprovalStatus.APPROVED)));
        when(skillRepository.findAllById(any())).thenReturn(List.of(skill(11, "SQL"), skill(10, "Java")));

        List<OrganizationSkillDistributionDTO> summary = service.getSkillSummary(7);

        assertEquals(List.of("Java", "SQL"), summary.stream().map(OrganizationSkillDistributionDTO::skillName).toList());
        assertEquals(3, summary.get(0).employeeCount());
        assertEquals(1, summary.get(1).employeeCount());
    }

    @Test
    void getSkillSummaryReturnsEmptyListForOrganizationWithoutMembers() {
        stubMembers(7);

        assertTrue(service.getSkillSummary(7).isEmpty());
        verify(personSkillRepository, never()).findByPersonIdInAndStatus(anyCollection(), any());
    }

    @Test
    void getSkillDistributionFiltersBySkillAndLevel() {
        stubMembers(7, person(1, "Ann", 7), person(2, "Bob", 7));
        when(personSkillRepository.findByPersonIdInAndStatus(anyCollection(), eq(ApprovalStatus.APPROVED)))
                .thenReturn(List.of(
                        personSkill(1, 10, 4, ApprovalStatus.APPROVED),
                        personSkill(2, 10, 2, ApprovalStatus.APPROVED),
                        personSkill(2, 11, 4, ApprovalStatus.APPROVED)));
        when(skillRepository.findAllById(any())).thenReturn(List.of(skill(10, "Java")));

        List<OrganizationSkillDistributionDTO> distribution = service.getSkillDistribution(7, 10, 4);

        assertEquals(1, distribution.size());
        assertEquals("Java", distribution.get(0).skillName());
        assertEquals(1, distribution.get(0).employeeCount());
    }

    @Test
    void getSkillDistributionWithoutFiltersReturnsTopFiveSkills() {
        stubMembers(7, person(1, "Ann", 7));
        when(personSkillRepository.findByPersonIdInAndStatus(anyCollection(), eq(ApprovalStatus.APPROVED)))
                .thenReturn(List.of(
                        personSkill(1, 1, 1, ApprovalStatus.APPROVED),
                        personSkill(1, 2, 1, ApprovalStatus.APPROVED),
                        personSkill(1, 3, 1, ApprovalStatus.APPROVED),
                        personSkill(1, 4, 1, ApprovalStatus.APPROVED),
                        personSkill(1, 5, 1, ApprovalStatus.APPROVED),
                        personSkill(1, 6, 1, ApprovalStatus.APPROVED)));
        when(skillRepository.findAllById(any())).thenReturn(List.of(
                skill(6, "F"), skill(5, "E"), skill(4, "D"), skill(3, "C"), skill(2, "B"), skill(1, "A")));

        List<OrganizationSkillDistributionDTO> distribution = service.getSkillDistribution(7, null, null);

        assertEquals(List.of("A", "B", "C", "D", "E"),
                distribution.stream().map(OrganizationSkillDistributionDTO::skillName).toList());
    }

    @Test
    void getSkillDistributionReturnsEmptyListForOrganizationWithoutMembers() {
        stubMembers(7);

        assertTrue(service.getSkillDistribution(7, 10, null).isEmpty());
    }

    @Test
    void filterOrganizationMembersReturnsAllMembersWhenNoFiltersAreSet() {
        stubMembers(7, person(1, "Ann", 7), person(2, "Bob", 7));

        assertEquals(List.of("Ann", "Bob"), names(service.filterOrganizationMembers(7, null, null)));
        verify(personSkillRepository, never()).findByPersonIdInAndStatus(anyCollection(), any());
    }

    @Test
    void filterOrganizationMembersReturnsOnlyMatchingEmployees() {
        stubMembers(7, person(1, "Ann", 7), person(2, "Bob", 7));
        when(personSkillRepository.findByPersonIdInAndStatus(anyCollection(), eq(ApprovalStatus.APPROVED)))
                .thenReturn(List.of(
                        personSkill(1, 10, 4, ApprovalStatus.APPROVED),
                        personSkill(2, 10, 2, ApprovalStatus.APPROVED)));

        assertEquals(List.of("Ann"), names(service.filterOrganizationMembers(7, 10, 4)));
        assertEquals(List.of("Ann", "Bob"), names(service.filterOrganizationMembers(7, 10, null)));
        assertEquals(List.of("Bob"), names(service.filterOrganizationMembers(7, null, 2)));
    }

    @Test
    void filterOrganizationMembersReturnsEmptyListForOrganizationWithoutMembers() {
        stubMembers(7);

        assertTrue(service.filterOrganizationMembers(7, 10, null).isEmpty());
    }

    @Test
    void getPersonByIdReturnsPerson() {
        when(personRepository.findById(1)).thenReturn(Optional.of(person(1, "Ann", 7)));

        assertEquals("Ann", service.getPersonById(1).getPersonName());
    }

    @Test
    void getPersonByIdReturnsNotFoundForUnknownPerson() {
        when(personRepository.findById(404)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> service.getPersonById(404));
    }

    @Test
    void getProficiencyLevelsReturnsAllLevels() {
        when(skillProficiencyLevelRepository.findAll()).thenReturn(List.of(level(1, "Beginner"), level(5, "Expert")));

        assertEquals(2, service.getProficiencyLevels().size());
    }

    @Test
    void getSkillCapacityCountsCoverageAndProficiencyDistribution() {
        stubMembers(7, person(1, "Ann", 7), person(2, "Bob", 7), person(3, "Cal", 7));
        when(skillProficiencyLevelRepository.findAll()).thenReturn(List.of(
                level(1, "Beginner"), level(4, "Advanced"), level(5, "Expert")));
        when(personSkillRepository.findByPersonIdInAndStatus(anyCollection(), eq(ApprovalStatus.APPROVED)))
                .thenReturn(List.of(
                        personSkill(1, 10, 4, ApprovalStatus.APPROVED),
                        personSkill(1, 11, 5, ApprovalStatus.APPROVED),
                        personSkill(2, 10, 1, ApprovalStatus.APPROVED)));

        OrganizationSkillCapacityDTO capacity = service.getSkillCapacity(7);

        assertEquals(3, capacity.totalEmployees());
        assertEquals(2, capacity.employeesWithSkills());
        assertEquals(1, capacity.employeesWithoutSkills());
        assertEquals(2, capacity.distinctSkills());
        assertEquals(66.67, capacity.skillCoveragePercentage(), 0.01);
        assertEquals(Map.of("Beginner", 1L, "Advanced", 1L, "Expert", 1L), capacity.proficiencyDistribution());
    }

    @Test
    void getSkillCapacityCountsUnknownProficiencyLevelSeparately() {
        stubMembers(7, person(1, "Ann", 7));
        when(skillProficiencyLevelRepository.findAll()).thenReturn(List.of(level(1, "Beginner")));
        when(personSkillRepository.findByPersonIdInAndStatus(anyCollection(), eq(ApprovalStatus.APPROVED)))
                .thenReturn(List.of(personSkill(1, 10, 9, ApprovalStatus.APPROVED)));

        OrganizationSkillCapacityDTO capacity = service.getSkillCapacity(7);

        assertEquals(1L, capacity.proficiencyDistribution().get("Unknown"));
        assertEquals(0L, capacity.proficiencyDistribution().get("Beginner"));
    }

    @Test
    void getOverallSkillCapacityHandlesNoEmployees() {
        when(personRepository.findAll()).thenReturn(List.of());
        when(skillProficiencyLevelRepository.findAll()).thenReturn(List.of(level(1, "Beginner")));

        OrganizationSkillCapacityDTO capacity = service.getOverallSkillCapacity();

        assertEquals(0, capacity.totalEmployees());
        assertEquals(0.0, capacity.skillCoveragePercentage());
        assertFalse(capacity.proficiencyDistribution().isEmpty());
        verify(personSkillRepository, never()).findByPersonIdInAndStatus(anyCollection(), any());
    }

    /**
     * Exec(1) <- Engineering(2) <- Data(3),
     * and Exec(1) <- Sales(4).
     * Parent organizations are determined by the
     * department manager's supervisor.
     */
    private void stubCompanyStructure() {
        when(organizationRepository.findAll()).thenReturn(List.of(
                org(1, "Exec", 100),
                org(2, "Engineering", 101),
                org(3, "Data", 102),
                org(4, "Sales", 103)));

        when(personRepository.findAll()).thenReturn(List.of(
                person(100, "Eve Exec", 1, null),
                person(101, "Ellen Eng", 1, 100),
                person(102, "Dan Data", 2, 106),
                person(103, "Sam Sales", 1, 100),
                person(105, "Fay Dev", 3, 102),
                person(106, "Engineering Supervisor", 2, 100)));
    }

    private List<String> names(List<Person> people) {
        return people.stream().map(Person::getPersonName).toList();
    }

    private Organization org(int id, String name, Integer managerPersonId) {
        Organization organization = new Organization();
        organization.setOrganizationId(id);
        organization.setOrganizationName(name);
        organization.setOrganizationManagerPersonId(managerPersonId);
        return organization;
    }

    private Person person(int id, String name, Integer organizationId) {
        Person person = new Person();
        person.setPersonId(id);
        person.setPersonName(name);
        person.setMemberOfOrganizationId(organizationId);
        return person;
    }
    private Person person( int id, String name, Integer organizationId, Integer managerId) { 
        Person person = person(id, name, organizationId); 
        person.setManagerPersonId(managerId); 
        return person; 
    }
    private void stubMembers(int orgId, Person... people) {
        when(organizationRepository.existsById(orgId)).thenReturn(true);
        when(personRepository.findByMemberOfOrganizationId(orgId)).thenReturn(List.of(people));
    }

    private PersonSkill personSkill(int personId, int skillId, int levelId, ApprovalStatus status) {
        PersonSkill personSkill = new PersonSkill();
        personSkill.setPersonId(personId);
        personSkill.setSkillId(skillId);
        personSkill.setSkillProficiencyLevelId(levelId);
        personSkill.setStatus(status);
        return personSkill;
    }

    private Skill skill(int id, String name) {
        Skill skill = new Skill();
        skill.setSkillId(id);
        skill.setSkillName(name);
        return skill;
    }

    private SkillProficiencyLevel level(int id, String name) {
        SkillProficiencyLevel level = new SkillProficiencyLevel();
        level.setSkillProficiencyLevelId(id);
        level.setSkillProficiencyLevelName(name);
        return level;
    }
}