Feature: Build a form in the form builder
  The editor makes a new form, adds its elements, makes one required, gives one a condition, sets the confirmation
  and an email handler; then a visitor sends it and the email arrives. The form is removed after the scenario.

  @critical
  Scenario: The editor builds a form, and a visitor sends it
    Given I am a logged in user with the "editor" user
    When I make a new form titled "Suite survey"
    And I add a "Text field" element titled "Your name"
    And I add a required "Email" element titled "Your email"
    And I add a "Radios" element titled "Attending as" with the options "Business, Private"
    And I add a "Text field" element titled "Company"
    Then the form should have the elements "Your name, Your email, Attending as, Company"
    And the "Your email" element should be required
    And the "Your name" element should not be required
    When I make the "Your name" element required
    Then the "Your name" element should be required
    When I show the "Company" element only when "Attending as" is "Business"
    And I set the confirmation of the "Suite survey" form to the message "Thanks, we read every answer."
    And I add an email handler to the "Suite survey" form sending to "team@example.com" with the subject "New survey answer"
    Then the "Suite survey" form should have the handler "Email"
    When I open the "Suite survey" form
    Then the "Your name" field should be required
    And the "Company" field should be hidden
    When I choose the radio button "Business"
    Then the "Company" field should be shown
    When I fill in "Your name" with "Ada Lovelace"
    And I fill in "Your email" with "ada@example.org"
    And I fill in "Company" with "Analytical Engines"
    And I send the form
    Then the form should confirm "Thanks, we read every answer."
    And an email to "team@example.com" with the subject "New survey answer" should arrive

  Scenario: The test forms are as the build made them
    Given I am a logged in user with the "admin" user
    When I open the "Build" page of the "Event registration" form
    Then the form should have the elements "Full name, Email address, How will you attend?, Dietary needs, Track, Sessions, Guests"
    And the "Full name" element should be required
    And the "Track" element should not be required
    And the "Event registration" form should have the handler "Confirmation email"
    And the "Feedback" form should not have the handler "Notification email"
