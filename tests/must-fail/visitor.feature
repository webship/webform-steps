@must-fail
Feature: Assertions of a form a visitor sends that must fail
  Each scenario asserts something that is not true of the test forms. Its last step must fail with the message of
  its description and a hint. None of them sends a form that goes through.

  Scenario: A form the site does not have
    Fails with: The "Form of dreams" form is not at /form/form-of-dreams
    Given I am not logged in
    When I open the "Form of dreams" form

  Scenario: A field the form does not have
    Fails with: The form has no field "Shoe size"
    Given I am not logged in
    When I open the "Event registration" form
    Then the "Shoe size" field should be required

  Scenario: An optional field asserted as required
    Fails with: Expected the "Track" field to be required
    Given I am not logged in
    When I open the "Event registration" form
    Then the "Track" field should be required

  Scenario: A required field asserted as optional
    Fails with: The "Full name" field is required, which was not expected
    Given I am not logged in
    When I open the "Event registration" form
    Then the "Full name" field should not be required

  Scenario: A field hidden by its condition asserted as shown
    Fails with: Expected the "Dietary needs" field to be shown
    Given I am not logged in
    When I open the "Event registration" form
    And I choose the radio button "Online"
    Then the "Dietary needs" field should be shown

  Scenario: Another message for a refused field
    Fails with: Expected the error "Name is too short" for the "Full name" field
    Given I am not logged in
    When I open the "Event registration" form
    And I send the form
    Then the "Full name" field should show the error "Name is too short"

  Scenario: An error for a field the send did not refuse
    Fails with: Expected an error for the "Track" field
    Given I am not logged in
    When I open the "Event registration" form
    And I send the form
    Then the "Track" field should show an error

  Scenario: A refused send asserted as confirmed
    Fails with: Expected the confirmation of a sent form
    Given I am not logged in
    When I open the "Event registration" form
    And I send the form
    Then the form should confirm the send

  Scenario: A form not sent at all asserted as refused
    Fails with: Expected the form to be refused
    Given I am not logged in
    When I open the "Event registration" form
    Then the form should have been refused

  Scenario: Another page of a form with several pages
    Fails with: Expected the form on the "Your comments" page
    Given I am not logged in
    When I open the "Feedback" form
    Then the form should be on the "Your comments" page

  Scenario: A button the form does not show
    Fails with: The form on screen has no button to its preview
    Given I am not logged in
    When I open the "Event registration" form
    And I go to the preview of the form

  Scenario: Another answer in the preview
    Fails with: Expected the preview to show "How was the day?" as "Poor"
    Given I am not logged in
    When I open the "Feedback" form
    And I choose the radio button "Good"
    And I go to the next page of the form
    And I go to the preview of the form
    Then the preview should show "How was the day?" as "Poor"

  Scenario: The confirmation page of a form that confirms on its own page
    Fails with: Expected the confirmation page of the form
    Given I am not logged in
    When I open the "Feedback" form
    Then I should be on the confirmation page of the form
