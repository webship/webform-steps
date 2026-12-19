Feature: A form with several pages and a preview
  The "Feedback" form of the test site: two pages, a preview before the send, the browser's own refusal of an empty
  required choice, and a confirmation page of its own.

  Background:
    Given I am not logged in
    And I open the "Feedback" form

  Scenario: The browser refuses to leave a page with its required choice empty
    Then the form should be on the "Your rating" page
    When I go to the next page of the form
    Then the form should be on the "Your rating" page
    And the "How was the day?" field should show an error

  @critical
  Scenario: The visitor goes through the pages, the preview and the confirmation page
    When I choose the radio button "Excellent"
    And I go to the next page of the form
    Then the form should be on the "Your comments" page
    When I go to the previous page of the form
    Then the form should be on the "Your rating" page
    When I go to the next page of the form
    And I fill in "Comments" with "A good day."
    And I go to the preview of the form
    Then the form should be on the "Preview" page
    And the preview should show "How was the day?" as "Excellent"
    And the preview should show "Comments" as "A good day."
    When I send the form
    Then I should be on the confirmation page "Thank you for your feedback"
    And the form should confirm "Your feedback was received."
