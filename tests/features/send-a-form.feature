Feature: A visitor sends a form
  The "Event registration" form of the test site, as a visitor meets it: the fields it marks as required, the
  field its condition shows after one answer, the messages of a refused send, the confirmation, and the emails its
  handlers send to the mail catcher.

  Background:
    Given I am not logged in
    And I open the "Event registration" form

  @critical
  Scenario: The form marks its required fields
    Then the "Full name" field should be required
    And the "Email address" field should be required
    And the "How will you attend?" field should be required
    And the "Track" field should not be required
    And the "Dietary needs" field should be hidden

  Scenario: A condition shows a field after one answer, and hides it after another
    When I choose the radio button "In person"
    Then the "Dietary needs" field should be shown
    When I choose the radio button "Online"
    Then the "Dietary needs" field should be hidden

  Scenario: A send with the required fields empty is refused, with a message for each
    When I send the form
    Then the form should not have been sent
    And the "Full name" field should show the error "Full name field is required."
    And the "Email address" field should show the error "Please give an email address we can write to."
    And the "How will you attend?" field should show an error
    And the "Track" field should not show an error

  Scenario: A value the field does not take is refused
    When I fill in "Full name" with "Ada Lovelace"
    And I fill in "Email address" with "ada@example.org"
    And I choose the radio button "Online"
    And I fill in "Guests" with "9"
    And I send the form
    Then the form should have been refused
    And the "Guests" field should show an error
    And the "Full name" field should not show an error

  @critical
  Scenario: A complete send is confirmed, and its handlers send their emails
    When I fill in "Full name" with "Ada Lovelace"
    And I fill in "Email address" with "ada@example.org"
    And I choose the radio button "In person"
    And I fill in "Dietary needs" with "Vegetarian"
    And I select "Testing" from "Track"
    And I check "Workshop"
    And I send the form
    Then the form should confirm "Thank you for registering, Ada Lovelace."
    And an email to "ada@example.org" with the subject "Your registration for the Webship testing day" should arrive
    And an email to "administrator@example.com" with the subject "New registration: Ada Lovelace" should arrive
    When I open the newest email to "ada@example.org"
    Then the email body should contain "Hello Ada Lovelace"
