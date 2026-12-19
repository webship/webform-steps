@must-fail
Feature: Assertions of the results and the form builder that must fail
  Each scenario asserts something that is not true of the test forms. Its last step must fail with the message of
  its description and a hint. None of them changes the site.

  Scenario: Another number of submissions
    Fails with: Expected the results of the "Event registration" form to list 3 submission(s)
    Given I am a logged in user with the "editor" user
    Then the results of the "Event registration" form should list 3 submissions

  Scenario: A form the overview does not list
    Fails with: The forms overview lists no form titled "Form of dreams"
    Given I am a logged in user with the "editor" user
    Then the results of the "Form of dreams" form should list 0 submissions

  Scenario: The newest submission of a form without one
    Fails with: The "Feedback" form has no submission to open
    Given I am a logged in user with the "editor" user
    When I open the newest submission of the "Feedback" form

  Scenario: Results downloaded without a submission
    Fails with: Expected the downloaded results to hold 2 submission(s)
    Given I am a logged in user with the "editor" user
    When I download the results of the "Feedback" form
    Then the downloaded results should hold 2 submissions

  Scenario: A column the download does not have
    Fails with: The downloaded results have no column "Shoe size"
    Given I am a logged in user with the "editor" user
    When I download the results of the "Feedback" form
    Then the downloaded results should have the column "Shoe size"

  Scenario: An account without a role asserted as reading the results
    Fails with: Expected the session to read the results of the "Event registration" form
    Given I am a logged in user with the "authenticated" user
    Then I should be able to read the results of the "Event registration" form

  Scenario: The editor asserted as kept out of the results
    Fails with: The session may read the results of the "Event registration" form, which was not expected
    Given I am a logged in user with the "editor" user
    Then I should not be able to read the results of the "Event registration" form

  Scenario: Elements in another order
    Fails with: Expected the form to have the elements "Email address, Full name", in that order
    Given I am a logged in user with the "admin" user
    When I open the "Build" page of the "Event registration" form
    Then the form should have the elements "Email address, Full name"

  Scenario: An element the form does not have
    Fails with: The form has no element titled "Shoe size"
    Given I am a logged in user with the "admin" user
    When I open the "Build" page of the "Event registration" form
    Then the "Shoe size" element should be required

  Scenario: An optional element asserted as required
    Fails with: Expected the "Track" element to be required
    Given I am a logged in user with the "admin" user
    When I open the "Build" page of the "Event registration" form
    Then the "Track" element should be required

  Scenario: A handler the form does not have
    Fails with: Expected the "Feedback" form to have the handler "Confirmation email"
    Given I am a logged in user with the "admin" user
    Then the "Feedback" form should have the handler "Confirmation email"

  Scenario: A page a form does not have
    Fails with: A form has no page named "Shop"
    Given I am a logged in user with the "admin" user
    When I open the "Shop" page of the "Event registration" form
