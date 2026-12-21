# Changelog

## 2.0.1 (2026-12-21)

- Every wait follows the webship-js steps standard (#3): its length comes from `worldParameters.timeouts` (webship-js's
  `waitBudget`) or from the new `worldParameters.forms.slowWait` (seconds; `WEBFORM_SLOW_WAIT`) for the flows longer
  than one step, which run with `OWN_LENGTH` and `withinTimeLimit` instead of step timeouts written in the code. No wait
  swallows an error that is not a timeout, the "Required" box of a new element and the confirmation type are ticked
  with `setChecked` instead of setting them in the page, clicks go through `clickLocator`, pages open through
  `gotoUrl`, and reads after a wait no longer wait for an element. Requires webship-js 2.0.22,
  @webship-js/drupal-core-steps 2.3.3 and @webship-js/mailpit-steps 2.0.1. Every step phrase is unchanged.

## 2.0.0 (2026-12-19)

- The first release: step definitions for the forms of Drupal sites built with the Webform module: the form builder
  (a new form, elements with their options, required, a condition, the confirmation message, email handlers), the
  form a visitor sends (required fields, conditions, the pages of a form and its preview, the messages of a refused
  send, the confirmation message and page), and the results (the list, a submission, deleting one, the CSV download,
  who may read them).
