<p align="center"><img src="https://raw.githubusercontent.com/webship/webform-steps/2.0.x/assets/logo.svg" alt="Webform logo" width="96"></p>

# webform-steps

[![Test](https://github.com/webship/webform-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/webform-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/webform-steps) · [GitHub](https://github.com/webship/webform-steps) · [Issues](https://github.com/webship/webform-steps/issues) · [Releases](https://github.com/webship/webform-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/webform-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing the forms of Drupal sites built with the
[Webform](https://www.drupal.org/project/webform) module, with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation
harness built on Playwright and Cucumber-js.

`@webship-js/webform-steps` brings two packs along: it depends on them and loads
them, so a project installs this one pack and has all three.
[`@webship-js/drupal-core-steps`](https://github.com/webship/drupal-core-steps)
gives the login by a handle of the users registry, the messages, pages and
listings of the site; [`@webship-js/mailpit-steps`](https://github.com/webship/mailpit-steps)
reads the mail the forms send in the site's mail catcher. This pack adds the forms:

- **the form builder**: a new form, its elements by the names the builder gives
  their types ("Text field", "Email", "Radios", "Select" …) with their options,
  the "Required" setting, a condition that shows an element after one answer,
  the elements of a form, its confirmation message, its email handlers;
- **the form a visitor sends**: opening it by its title, the fields it marks as
  required, the fields its conditions show or hide, the pages of a form with
  several pages and its preview, sending it, the messages of a refused send
  (the site's own, or the browser's when it refuses first), the confirmation
  message and the confirmation page;
- **the results**: the number of submissions, one submission and what it shows
  for a field, deleting one, a download of the results as comma-separated values
  and what it holds, and the refusal for an account that may not read them.

No step phrase names the platform: a scenario reads `When I add a required "Email"
element titled "Your email"` and `Then the "Full name" field should show the error
"Full name field is required."`.

The steps target Drupal ~11.5.0 with Webform 6.3. Drupal 12 is not tested yet: no
release of Webform allows it (6.3.2 requires `^10.3 || ^11.0`).

CI builds a real site with [DDEV](https://ddev.com) on the runner (Drupal ~11.5.0
from the recommended project, Webform from drupal.org, the pack's test forms and
accounts), and runs the whole suite against it twice on Node.js 24 and 26 on every
push and pull request, checking after each run that the site holds what it held
before, then the assertions that must fail; see
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. PHP, Composer, Drush and the database run in DDEV's containers.

**1. The site.** The pack's own build script (the one CI runs) makes the site in a DDEV project of type `drupal11`: Drupal ~11.5.0 (the Standard profile), Webform and its UI from drupal.org, the pack's test forms ("Event registration" and "Feedback", from [`site/forms/`](site/forms/), next to the "Contact" form the module installs) and the three accounts of [Test users](#test-users). Mail goes to the project's mail catcher. It takes about three minutes.

```bash
git clone https://github.com/webship/webform-steps.git
SITE_DIR="$PWD/webform-site" webform-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://webformsteps.ddev.site`, its mail catcher at `https://webformsteps.ddev.site:8026`. Its accounts are `administrator`, `editor` and `authenticated`, each with the password `dD.123123ddd` (step 3 names them).

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its Webform plugin builds the same site instead, with the core's Drupal builder, in a sites folder of the workspace (`dev/` here; `test/`, `sandboxes/` and `demos/` work the same):

```bash
bash core/scripts/plugins.sh --require webform --with-needs
bash core/scripts/plugins.sh --activate webform --with-needs
bash core/scripts/plugins.sh --install webform
bash dev/cmd-webform-project.sh webformsite --install --add-users --sample-forms
```

That site answers at `https://webformsite.ddev.site`. `--sample-forms` makes the same test forms the features name. Its accounts are the plugin's, the same three with the workspace's shared password `dD.123123ddd`: `administrator`, `editor` and `authenticated` (step 3 names them). The workspace's own account is the installer's.

**2. A test project.**

```bash
mkdir webform-tests && cd webform-tests
npm init -y
npm install --save-dev webship-js @webship-js/webform-steps
npx init-webship-js
```

`npx init-webship-js` writes `cucumber.js`, `playwright.config.ts`, the `tests/` folders with a first feature and the `npm test` scripts, and installs Chromium. npm installs `@webship-js/drupal-core-steps` and `@webship-js/mailpit-steps` along with the pack.

**3. `cucumber.js`.** Replace the file with the wiring of the pack: the step files of webship-js and of the pack (which loads the other two packs' itself), the tags that keep the assertions that must fail out of a normal run, the address of the site and of its mail catcher, and the accounts (the JSON of [Test users](#test-users)).

```javascript
const launchUrl = (process.env.LAUNCH_URL || 'https://webformsteps.ddev.site').replace(/\/+$/, '');

module.exports = {
  default: {
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',
      'node_modules/@webship-js/webform-steps/tests/step-definitions/**/*.js',
      'tests/step-definitions/**/*.js',
    ],
    paths: ['tests/features/**/*.feature'],
    // Work in progress and the assertions that must fail stay out of a normal run.
    tags: 'not @wip and not @must-fail',
    format: ['@cucumber/pretty-formatter', 'json:tests/reports/cucumber_report.json'],
    worldParameters: {
      launchUrl,
      // The waits webship-js adds around each page, scenario and step (milliseconds).
      minWaitTime: { page: 3000, before_scenario: 0, after_scenario: 0, before_step: 0, after_step: 0 },
      users: {
        admin: { username: 'administrator', password: 'dD.123123ddd', email: 'administrator@example.com', isAdmin: true },
        editor: { username: 'editor', password: 'dD.123123ddd', email: 'editor@example.com', roles: ['content_editor'] },
        authenticated: { username: 'authenticated', password: 'dD.123123ddd', email: 'authenticated@example.com', roles: [] },
      },
      // The site's mail catcher (port 8026 of a DDEV site), where the mail steps read what the forms send.
      mail: { url: process.env.MAIL_URL || `${launchUrl}:8026`, wait: 20 },
      // The account that removes what a scenario made, and the length (seconds) of a flow longer than one step.
      forms: { cleanupUser: 'admin', slowWait: 120 },
      // The ceilings of the waits, in ms (webship-js's waitBudget; WEBSHIP_WAIT_LOOKUP, _STEP and _PAGE win).
      timeouts: { lookup: 5000, step: 10000, page: 30000 },
    },
  },
};
```

On the Workspace way, the users are the plugin's: the same handles and accounts.

**4. A first feature.** Save it as `tests/features/registration.feature`:

```gherkin
Feature: The registration form
  Scenario: A visitor registers and gets the confirmation and the email
    Given I am not logged in
    When I open the "Event registration" form
    Then the "Full name" field should be required
    When I fill in "Full name" with "Ada Lovelace"
    And I fill in "Email address" with "ada@example.org"
    And I choose the radio button "In person"
    Then the "Dietary needs" field should be shown
    When I send the form
    Then the form should confirm "Thank you for registering, Ada Lovelace."
    And an email to "ada@example.org" with the subject "Your registration for the Webship testing day" should arrive

  Scenario: An account without a role may not read the results
    Given I am a logged in user with the "authenticated" user
    Then I should not be able to read the results of the "Event registration" form
```

**5. Run it.** Set `LAUNCH_URL` to the address of the site (step 1), and run:

```bash
LAUNCH_URL=https://webformsteps.ddev.site npx cucumber-js
```

On the Workspace way, `LAUNCH_URL=https://webformsite.ddev.site`. The run prints three scenarios (the two above and the home page check `npx init-webship-js` wrote) and their 14 steps, all green. For the whole suite of this pack, copy its features (`node_modules/@webship-js/webform-steps/tests/features/*.feature`) into `tests/features/`.

### What the suite tests

The features in [`tests/features/`](tests/features/) cover each area on the test site: the form builder (a new form "Suite survey" with its elements, a required one, a condition, a confirmation and an email handler, then sent by a visitor), the registration form a visitor sends (required fields, a condition, refused sends with the site's messages, a complete send with its confirmation and both emails), the form with two pages (the browser's refusal, the pages, the preview, the confirmation page), and the results (a submission, its download, deleting it, who may read them). The forms a scenario makes and the submissions it sends are removed after it, by the account `worldParameters.forms.cleanupUser` names (`admin`); a submission that was there before is never touched.

## Requirements

- Node.js 24 or later
- A webship-js 2.0 test project (webship-js 2.0.21 or later)
- A Drupal 11 site with Webform 6.3, its UI module for the form builder steps, accounts on it for the suite, and a mail catcher with the Mailpit API for the mail steps (every DDEV project has one)

## Install

```bash
npm install --save-dev webship-js @webship-js/webform-steps
```

npm installs `@webship-js/drupal-core-steps` and `@webship-js/mailpit-steps` with it. List only this pack's step files in `cucumber.js`: it loads the other two packs' itself. A project that also lists either pack's glob is fine while npm installed one copy of it (Node loads a file once); a second, nested copy (the project pins another release line of that pack) would register its steps twice, so drop that glob then. A Drupal CMS project can load the Drupal CMS pack beside this one: no phrase of the two is ambiguous.

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-webform`](https://github.com/webship/workspace-webform) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-webform#install).

## How the steps find things and wait

The steps find everything the way a person does, and wait on the site's own signals, never on the clock:

- **A form** is named by its title. A visitor opens it at the address the form builder gives it, `/form/<machine name with dashes>`, the machine name worked out from the title as the builder does; when the form has another address, the forms overview finds it (for an account that may see it). On screen, a form of the module is `form.webform-submission-form`; its machine name comes from its hidden `form_id`.
- **A field** is named by the label a person reads above it, or by the legend of a group of radios or checkboxes. Its required mark is the label's `form-required` class or the control's `required` state.
- **A condition** shows or hides a field in the browser; the steps wait for the field's wrapper to be shown or hidden.
- **Sending** presses the form's submit button, whatever its label, and waits for the answer. A browser that refuses an empty required field first (a form without "Disable client-side validation") sends nothing: the step records the fields it refused, and the error steps read the browser's own message for them. Otherwise an error is the site's: the message under the field, or the error message at the top of the page that names the field.
- **The pages of a form** are named as its progress bar names them (`.webform-progress`, the current one `is-active`); the next, previous and preview buttons are the module's `webform-button--next`, `--previous` and `--preview`.
- **The confirmation** is the module's `.webform-confirmation` (inline or on its own page, `/confirmation`), or the status message of a "Message" confirmation.
- **The form builder** works in its dialogs as a person does: "Add element", the type by its name, the element's title, its "Required" box, its options; the "Conditions" tab of an element with the condition builder; the "Required" boxes of the Build page and "Save elements". It waits for the dialog's AJAX to finish (jQuery's active requests and Drupal's throbbers).
- **The results** are the module's pages of a form: the list of submissions (each by its number, newest first), a submission's page (each field by its label), the "Download" page with its default choices (comma-separated values, the field labels as column names).
- **After each scenario** the forms it made and the submissions it sent are removed, by a separate session of the account `worldParameters.forms.cleanupUser` names; the newest submission of a form is noted before the scenario first sends it, so only newer ones go.
- **Every wait** has a length from the configuration: `worldParameters.timeouts` (webship-js's `waitBudget`: `lookup` 5 s, `step` 10 s, `page` 30 s by default). A flow longer than one step may take (adding an element or a condition through the builder's dialogs, an email handler, the download of the results, the cleanup after a scenario) is bounded by `worldParameters.forms.slowWait` (seconds; `WEBFORM_SLOW_WAIT` wins; the `page` length by default). No step sleeps.
- **The mail** of the handlers is read in the site's mail catcher by the mail steps (`@webship-js/mailpit-steps`); they read only the mail that came after the scenario started.

## Test users

The accounts are configuration: the build script (or the Workspace plugin) makes them and `cucumber.js` names them; a feature never creates or deletes one.

| Handle | Account | Role | What it is for |
| --- | --- | --- | --- |
| `admin` | `administrator` | Administrator | every form, and the cleanup after each scenario |
| `editor` | `editor` | Content editor, with the permissions to build forms and to read, change and delete every form's results | the form builder, the results |
| `authenticated` | `authenticated` | none | sends a form; may not read its results |

```json
{
  "admin": { "username": "administrator", "password": "dD.123123ddd", "email": "administrator@example.com" },
  "editor": { "username": "editor", "password": "dD.123123ddd", "email": "editor@example.com" },
  "authenticated": { "username": "authenticated", "password": "dD.123123ddd", "email": "authenticated@example.com" }
}
```

## Steps

### `webform-builder.steps.js` (9)

- `I make a new form titled "Suite survey"`, `I make a new form titled "Suite newsletter sign-up"`: Make a new form with the form builder, by its title, from the forms overview's "Add webform" page: the machine name follows the title, and the form opens on its Build page. The form is removed after the scenario.
- `I add a "Text field" element titled "Full name"`, `I add a required "Email" element titled "Email address"`: Add an element to the form whose Build page is on screen, the way the form builder does it: "Add element", the element type by the name the builder shows ("Text field", "Email", "Radios", "Select", "Checkboxes", "Textarea", "Number"), its title, and for a type with options the options (comma-separated texts). "required" ticks its "Required" box.
- `I make the "Full name" element required`, `I make the "Dietary needs" element optional`: Make an element of the form on screen required, or optional, with the "Required" box of its row on the Build page, and save the elements.
- `I show the "Dietary needs" element only when "Format" is "In person"`, `we show the "Guests" element only when "Format" is "In person"`: Give an element of the form on screen a condition: it is shown only when another element has a value. It is set in the element's "Conditions" tab, with the condition builder (state "Visible", the other element, "Value is", the value), and saved.
- `the form should have the elements "Full name, Email address"`, `the form should have the elements "Full name, Email address, Format"`: Assert the elements of the form whose Build page is on screen, by their titles, in their order (or, with "include", that they are among them).
- `the "Full name" element should be required`, `the "Dietary needs" element should not be required`: Assert that an element of the form whose Build page is on screen is required, or not, as the "Required" box of its row says.
- `I set the confirmation of the "Suite survey" form to the message "Thanks, we read every answer."`, `we set the confirmation of the "Suite survey" form to the message "Thank you."`: Set the confirmation of a form to a message shown on the form's page after a send, with its text, on the form's "Confirmation settings" page.
- `I add an email handler to the "Suite survey" form sending to "team@example.com" with the subject "New answer"`, `I add an email handler to the "Suite survey" form sending to the "Email address" field with the subject "Thank you"`: Add an email handler to a form on its "Emails / Handlers" page: the email goes to an address (or to the address a visitor gives in a field, by the field's title), with a subject. The handler sends after each send of the form; the mail steps read it in the mail catcher.
- `the "Event registration" form should have the handler "Confirmation email"`, `the "Event registration" form should have the handler "Notification email"`: Assert the handlers of a form, as its "Emails / Handlers" page lists them, by their title.

### `webform-results.steps.js` (9)

- `I open the "Results" page of the "Event registration" form`, `I open the "Build" page of the "Suite survey" form`: Open a page of a form in the administration, by the name of the page and the title of the form: "Build", "Test", "Settings", "Confirmation settings", "Emails / Handlers", "Results", "Download", "View".
- `the results of the "Event registration" form should list 1 submission`, `the results of the "Event registration" form should list 0 submissions`: Assert how many submissions the results of a form list, as its results page counts them.
- `I open the newest submission of the "Event registration" form`, `I open the newest submission of the "Feedback" form`: Open the newest submission of a form, from its results, as a person does from the list.
- `the submission should show "Full name" as "Ada Lovelace"`, `the submission should show "How will you attend?" as "In person"`: Assert what the submission on screen shows for a field: its label and the value that was sent, as the submission's page shows them.
- `I delete the newest submission of the "Event registration" form`, `I delete the newest submission of the "Feedback" form`: Delete the newest submission of a form, from its results, with the confirmation the site asks for.
- `I download the results of the "Event registration" form`, `I download the results of the "Feedback" form`: Download the results of a form as a file of comma-separated values, from its "Download" page with its default choices, as a person does, and keep the file for the steps that read it.
- `the downloaded results should hold 1 submission`, `the downloaded results should hold 2 submissions`: Assert how many submissions the downloaded results hold (the rows after the header row).
- `the downloaded results should have the column "Full name"`, `the downloaded results should have the column "Email address"`: Assert that the downloaded results have a column, by the label of the field, or that a row of them holds a value, in a column or anywhere.
- `I should not be able to read the results of the "Event registration" form`, `we should not be able to read the results of the "Feedback" form`: Assert that the session may not read the results of a form: its results page answers "Access denied" (or the login form). The form is found at the address its title gives, as an account without access cannot see the forms overview.

### `webform-visitor.steps.js` (11)

- `I open the "Event registration" form`, `I am on the "Contact" form`: The wrapper of a field of the form on screen, by the label a person reads: the label of the field, or the legend of a group of radios or checkboxes. / async function fieldWrapper(world, label) { const form = await formOnScreen(world); const name = new RegExp(`^\\s*${escapeRegExp(clean(label))}\\s*\\*?\\s*$`, 'i'); const byLabel = form.locator('.js-form-item, .js-form-wrapper, fieldset').filter({ has: world.page.locator(':scope > label, :scope > legend, :scope > legend span, :scope > .fieldset__legend span, :scope > legend .fieldset-legend, :scope > .form-item__label').filter({ hasText: name }), }); if (await byLabel.count()) return byLabel.first(); const labels = await form.locator('label, legend').allInnerTexts().catch(() => []); throw friendly({ message: `The form has no field "${label}".`, cause: `its fields are: ${[...new Set(labels.map(clean).filter(Boolean))].join(', ')}`, hint: 'Name a field by the label a person reads above it (the legend of a group of radios or checkboxes).', }); }
- `I send the form`, `I send the form`: Send the form on screen with its submit button, whatever its label ("Submit", "Register", "Send message"), and wait for the answer of the site. A required field left empty can be refused by the browser itself, before anything is sent: the step then records the fields the browser refused, for the steps that read the messages.
- `I go to the next page of the form`, `I go to the previous page of the form`: Go to the next or the previous page of a form with several pages, or to its preview, with the button the form shows for it, and wait until that page is on screen.
- `the form should be on the "Your rating" page`, `the form should be on the "Your comments" page`: Assert the page of a form with several pages that is on screen, by its title as the progress bar of the form names it (the preview is "Preview").
- `the "Full name" field should be required`, `the "Email address" field should be required`: Assert that a field of the form on screen is marked as required (the mark after its label, and the required state of its control), or is not.
- `the "Dietary needs" field should be shown`, `the "Dietary needs" field should be hidden`: Assert that a field of the form on screen is shown or hidden, the way the form's conditions leave it after the visitor's last answer. The step waits for the condition to apply.
- `the "Full name" field should show the error "Full name field is required."`, `the "Email address" field should show the error "Please give an email address we can write to."`: Assert the message the site, or the browser, gives for a field after a refused send: its message under the field, an error message at the top of the page that names it, or, when the browser refused the form before sending it, the browser's own message for the field. The expected text is a part of the message; without it the step asserts there is one.
- `the form should not have been sent`, `the form should not have been sent`: Assert that the last send did not go through: the form is still on screen and no confirmation was shown, because the browser or the site refused it.
- `the form should confirm "Thank you for registering, Ada Lovelace."`, `the form should confirm "Your feedback was received."`: Assert the confirmation the form gives after a send: a confirmation message on the page (or on the confirmation page the form goes to), with the expected text in it. Without a text, any confirmation will do.
- `I should be on the confirmation page of the form`, `we should be on the confirmation page of the form`: Assert that the form went to its confirmation page after the send (the page type of confirmation), titled as the form's settings say.
- `the preview should show "Comments" as "A good day."`, `the preview should show "How was the day?" as "Excellent"`: Assert what the preview of a form shows for a field, before it is sent.

### Phrases shared with other packs

The login, the site's messages and pages come from the Drupal Core pack, and the mail from the mail catcher's pack, which this pack loads. Loaded beside the Drupal CMS pack (whose Forms recipe uses the same module), no step is ambiguous: its `the form confirmation`, `the "…" form should have N submissions` and `clear the submissions of the "…" form` stay its own. The same words are used, one profile per system, by other packs: `the "…" field should be required` (odoo), `the "…" field should show the error "…"` (contact-form-7, payload, strapi), `I send the form` (contact-form-7, nextjs, payload).

## Testing this package

```bash
npm install
SITE_DIR="$PWD/../webform-site" .github/scripts/build-ddev-site.sh
npm run test:examples      # the examples and the features against the step patterns (this pack, the two it brings, webship-js)
npm run test:paths         # a feature or a scenario named on the command line runs alone
npx cucumber-js --dry-run  # no undefined and no ambiguous step
npm test                   # the suite, against the site
npm run test:must-fail     # assertions that must fail, each with its message
```

`LAUNCH_URL` points the suite at another site; `npx cucumber-js tests/features/results.feature` runs one feature and `npx cucumber-js tests/features/results.feature:<line>` one scenario; `FEATURES` runs a subset too; `CUCUMBER_TAGS=@critical` runs the smoke lane; `HEADLESS=false` shows the browser. `EXTRA_STEP_DIRS` (comma-separated folders) makes `npm run test:examples` check the phrases against more packs, such as the Drupal CMS pack's.

`tests/must-fail/` holds scenarios that assert something that is not true on the test site. `npm run test:must-fail` runs them and checks that each one fails at its last step, with the message it announces and a hint: a step that cannot fail proves nothing.

A run stopped half way can leave a "Suite" form or submissions behind; the build script puts the site back without building anything, and prints what it holds:

```bash
RESET_ONLY=1 SITE_DIR="$PWD/../webform-site" .github/scripts/build-ddev-site.sh
COUNTS_ONLY=1 SITE_DIR="$PWD/../webform-site" .github/scripts/build-ddev-site.sh
```

## How the steps were written

Every screen a step touches was opened in a real browser first, and the step was written from what is there: the labels a person reads, the stable attributes and classes of the module, what the form builder does in its dialogs, the exact messages. The module's own JavaScript tests (GPL-2.0-or-later) were read for its flows (the pages of a form, conditions, the results list); nothing of them is copied. The steps are proven on Drupal 11.5.1 (the Standard profile, with its Default Admin theme) and Webform 6.3.2, PHP 8.4, in US English, with Chromium.

The test forms in [`site/forms/`](site/forms/) are the pack's own, under its licence.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT

## Logo

The logo in this README is drawn for this pack after the Webform module's own icon (the drop and the form of `images/logo/webform_icon_36.png`, GPL-2.0-or-later, in the module's repository). The Webform and Drupal names and logos are trademarks of their owners; this pack is not affiliated with or endorsed by them.
