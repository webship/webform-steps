Feature: The results of a form
  What the team reads after a visitor sends the "Event registration" form: the list of submissions, one submission,
  a download of the results, and who may read them. The submissions a scenario sends are removed after it.

  Background:
    Given I am not logged in
    And I open the "Event registration" form
    And I fill in "Full name" with "Grace Hopper"
    And I fill in "Email address" with "grace@example.org"
    And I choose the radio button "Online"
    And I select "Development" from "Track"
    And I check "Keynote"
    And I send the form
    And the form should confirm "Thank you for registering, Grace Hopper."

  @critical
  Scenario: The editor reads the submission in the results
    Given I am a logged in user with the "editor" user
    Then the results of the "Event registration" form should list 1 submission
    When I open the newest submission of the "Event registration" form
    Then the submission should show "Full name" as "Grace Hopper"
    And the submission should show "How will you attend?" as "Online"
    And the submission should show "Track" as "Development"
    And the submission should show "Sessions" as "Keynote"
    And the submission should not show "Dietary needs"

  Scenario: The editor downloads the results
    Given I am a logged in user with the "editor" user
    When I download the results of the "Event registration" form
    Then the downloaded results should hold 1 submission
    And the downloaded results should have the column "Full name"
    And the downloaded results should contain "grace@example.org" in the column "Email address"
    And the downloaded results should not contain "Ada Lovelace"

  Scenario: The administrator deletes a submission
    Given I am a logged in user with the "admin" user
    When I delete the newest submission of the "Event registration" form
    Then the results of the "Event registration" form should list 0 submissions

  Scenario: An account without a role may not read the results; the editor may
    Given I am a logged in user with the "authenticated" user
    Then I should not be able to read the results of the "Event registration" form
    Given I am a logged in user with the "editor" user
    Then I should be able to read the results of the "Event registration" form
