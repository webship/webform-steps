'use strict';

// The results of a form: the list of its submissions, one submission, a
// download of the results, and the refusal for an account that may not read
// them. A form is named by its title; its pages are found from the forms
// overview, so these steps need an account that may see it, except the
// refusal, which is checked at the address the title gives.

const fs = require('fs');
const { When, Then } = require('@cucumber/cucumber');
const {
  ADMIN,
  wait,
  slowWait,
  OWN_LENGTH,
  withinTimeLimit,
  clickLocator,
  setChecked,
  isTimeout,
  gotoUrl,
  getLastResponse,
  budget,
  navigate,
  waitForPageLoad,
  friendly,
  clean,
  machineName,
  formId,
  formPageUrl,
  latestSid,
} = require('./webform-helpers');

/** The submissions on the results page of a form: their numbers, newest first. */
async function listedSids(world, id) {
  return world.page.locator(`a[href*="${ADMIN}/manage/${id}/submission/"]`).evaluateAll((links) => [...new Set(links
    .map((a) => Number((a.getAttribute('href').match(/\/submission\/(\d+)(?:[?#]|$)/) || [])[1]))
    .filter(Boolean))].sort((a, b) => b - a)).catch(() => []);
}

/** The total the results page states ("2 submissions"), or the rows it lists when it states none. */
async function resultsTotal(world, id) {
  // The page is loaded: one read of what it states (no wait for an element).
  const summary = clean((await world.page.locator('.webform-results-summary, .webform-submissions-summary, [data-drupal-selector="edit-info"]').allInnerTexts())[0]);
  const m = summary.match(/(\d+)\s+submissions?/i) || summary.match(/of\s+(\d+)/i);
  if (m) return Number(m[1]);
  if (await world.page.getByText(/no submissions/i).count()) return 0;
  return (await listedSids(world, id)).length;
}

/**
 * Open a page of a form in the administration, by the name of the page and
 * the title of the form: "Build", "Test", "Settings", "Confirmation
 * settings", "Emails / Handlers", "Results", "Download", "View".
 *
 * Example #1: When I open the "Results" page of the "Event registration" form
 * Example #2: And I open the "Build" page of the "Suite survey" form
 * Example #3: When we open the "Emails / Handlers" page of the "Event registration" form
 * Example #4: Given I am on the "Download" page of the "Event registration" form
 * Example #5: Given we are on the "Confirmation settings" page of the "Feedback" form
 *
 */
When(/^(?:(?:I|we) open|(?:I am|we are) on) the "([^"]*)" page of the "([^"]*)" form$/, async function (pageName, title) {
  const id = await formId(this, title);
  await navigate(this, formPageUrl(id, pageName));
  const status = await this.page.evaluate(() => document.body.className).catch(() => '');
  const heading = clean((await this.page.locator('h1').allInnerTexts())[0]);
  if (/access denied|page not found/i.test(heading)) {
    throw friendly({
      message: `The "${pageName}" page of the "${title}" form could not be opened.`,
      cause: `the site answered "${heading}" (${status.includes('user-logged-in') ? 'logged in' : 'not logged in'})`,
      hint: 'Log in as an account that may administer the form or read its results.',
    });
  }
});

/**
 * Assert how many submissions the results of a form list, as its results page
 * counts them.
 *
 * Example #1: Then the results of the "Event registration" form should list 1 submission
 * Example #2: And the results of the "Event registration" form should list 0 submissions
 * Example #3: Then the results of the "Feedback" form should list at least 1 submission
 * Example #4: And the results of the "Contact" form should list 2 submissions
 * Example #5: Then the results of the "Feedback" form should list 0 submissions
 *
 */
Then(/^the results of the "([^"]*)" form should list (at least )?(\d+) submissions?$/, async function (title, atLeast, expected) {
  const id = await formId(this, title);
  await navigate(this, formPageUrl(id, 'results'));
  const count = await resultsTotal(this, id);
  const want = Number(expected);
  if (!(atLeast ? count >= want : count === want)) {
    throw friendly({
      message: `Expected the results of the "${title}" form to list ${atLeast ? 'at least ' : ''}${want} submission(s).`,
      cause: `its results page lists ${count}`,
      hint: 'A scenario sees only what was sent before the step; the submissions of other scenarios are removed after each of them.',
    });
  }
});

/**
 * Open the newest submission of a form, from its results, as a person does
 * from the list.
 *
 * Example #1: When I open the newest submission of the "Event registration" form
 * Example #2: And I open the newest submission of the "Feedback" form
 * Example #3: When we open the newest submission of the "Contact" form
 * Example #4: And we open the newest submission of the "Event registration" form
 * Example #5: When I open the newest submission of the "Contact" form
 *
 */
When(/^(?:I|we) open the newest submission of the "([^"]*)" form$/, async function (title) {
  const id = await formId(this, title);
  const sid = await latestSid(this, this.page, id);
  if (!sid) {
    throw friendly({ message: `The "${title}" form has no submission to open.`, cause: 'its results page lists none', hint: 'Send the form first, then open its results.' });
  }
  await navigate(this, `${ADMIN}/manage/${id}/submission/${sid}`);
  this.formSubmissionOpen = { id, sid };
});

/**
 * Assert what the submission on screen shows for a field: its label and the
 * value that was sent, as the submission's page shows them.
 *
 * Example #1: Then the submission should show "Full name" as "Ada Lovelace"
 * Example #2: And the submission should show "How will you attend?" as "In person"
 * Example #3: Then the submission should show "Sessions" as "Workshop"
 * Example #4: And the submission should not show "Dietary needs"
 * Example #5: Then the submission should show "Email address" as "ada@example.org"
 *
 */
Then(/^the submission should (?:show "([^"]*)" as "([^"]*)"|not show "([^"]*)")$/, async function (label, value, absent) {
  const data = this.page.locator('.webform-submission-data').first();
  try {
    await data.waitFor({ state: 'visible', timeout: wait(this) });
  } catch (error) {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: 'No submission is on screen.', cause: `${this.page.url()} shows no submission`, hint: 'Open one first: When I open the newest submission of the "<title>" form.' });
  }
  const items = await data.locator('.webform-element').evaluateAll((els) => els.map((el) => {
    const title = el.querySelector('.webform-element--title, label, legend');
    const titleText = title ? title.textContent : '';
    return { title: titleText.replace(/\s+/g, ' ').trim(), text: el.textContent.replace(titleText, '').replace(/\s+/g, ' ').trim() };
  }));
  const name = clean(label || absent).toLowerCase();
  const item = items.find((i) => i.title.toLowerCase() === name);
  if (absent) {
    if (item) throw friendly({ message: `The submission shows "${absent}", which was not expected.`, cause: `it shows it as "${item.text}"`, hint: 'A submission leaves out a field that was sent empty.' });
    return;
  }
  if (!item || !item.text.includes(clean(value))) {
    throw friendly({
      message: `Expected the submission to show "${label}" as "${value}".`,
      cause: item ? `it shows "${item.text}"` : `it shows ${items.map((i) => `"${i.title}"`).join(', ') || 'nothing'}`,
      hint: 'A field is named by its label; a choice shows the text of the option, not its key.',
    });
  }
});

/**
 * Delete the newest submission of a form, from its results, with the
 * confirmation the site asks for.
 *
 * Example #1: When I delete the newest submission of the "Event registration" form
 * Example #2: And I delete the newest submission of the "Feedback" form
 * Example #3: When we delete the newest submission of the "Contact" form
 * Example #4: And we delete the newest submission of the "Event registration" form
 * Example #5: When I delete the newest submission of the "Contact" form
 *
 */
When(/^(?:I|we) delete the newest submission of the "([^"]*)" form$/, async function (title) {
  const id = await formId(this, title);
  const sid = await latestSid(this, this.page, id);
  if (!sid) {
    throw friendly({ message: `The "${title}" form has no submission to delete.`, cause: 'its results page lists none', hint: 'Send the form first.' });
  }
  await navigate(this, `${ADMIN}/manage/${id}/submission/${sid}/delete`);
  const box = this.page.locator('form input[type="checkbox"][name="confirm"]').first();
  if (await box.count()) await setChecked(box, true, { timeout: wait(this, 'lookup') });
  await Promise.all([
    this.page.waitForLoadState('domcontentloaded', { timeout: wait(this) }),
    clickLocator(this.page, this.page.locator('form [data-drupal-selector="edit-submit"]').filter({ visible: true }).first(), 'Delete', { world: this }),
  ]);
  await waitForPageLoad(this.page, budget(this));
});

/**
 * Download the results of a form as a file of comma-separated values, from
 * its "Download" page with its default choices, as a person does, and keep
 * the file for the steps that read it.
 *
 * Example #1: When I download the results of the "Event registration" form
 * Example #2: And I download the results of the "Feedback" form
 * Example #3: When we download the results of the "Contact" form
 * Example #4: And we download the results of the "Event registration" form
 * Example #5: When I download the results of the "Feedback" form
 *
 */
When(/^(?:I|we) download the results of the "([^"]*)" form$/, OWN_LENGTH, async function (title) {
  // Several pages and dialogs: longer than one step may take, bounded by worldParameters.forms.slowWait.
  return withinTimeLimit(slowWait(this), `The download of the results of the "${title}" form`, async () => {
    const id = await formId(this, title);
    await navigate(this, formPageUrl(id, 'download'));
    const button = this.page.locator('form [data-drupal-selector="edit-submit"], form input[type="submit"][value="Download"]').filter({ visible: true }).first();
    if (!(await button.count())) {
      throw friendly({ message: `The "Download" page of the "${title}" form has no Download button.`, cause: `${this.page.url()}`, hint: 'Log in as an account that may read the results of the form.' });
    }
    let download;
    try {
      [download] = await Promise.all([
        this.page.waitForEvent('download', { timeout: slowWait(this) }),
        clickLocator(this.page, button, 'Download', { world: this }),
      ]);
    } catch (error) {
      if (!isTimeout(error)) throw error;
      const errors = (await this.page.locator('.messages--error').allInnerTexts().catch(() => [])).map(clean).filter(Boolean);
      throw friendly({
        message: `The results of the "${title}" form were not downloaded.`,
        cause: errors.length ? `the page says "${errors.join('", "')}"` : `the browser got no file within ${Math.round(slowWait(this) / 1000)} seconds`,
        hint: 'A form with many submissions builds its file in steps first; the file comes at the end of them.',
      });
    }
    const file = await download.path();
    this.formResultsFile = { name: download.suggestedFilename(), text: fs.readFileSync(file, 'utf8').replace(/^﻿/, '') };
  });
});

/** The rows of the downloaded results: a header row and the submissions, each a list of cells (comma-separated, quoted). */
function csvRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') { quoted = false; } else { cell += c; }
    } else if (c === '"') { quoted = true; } else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else { cell += c; }
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ''));
}

/** The downloaded results, or a readable failure. */
function downloaded(world) {
  if (!world.formResultsFile) {
    throw friendly({ message: 'No results were downloaded in this scenario.', hint: 'Download them first: When I download the results of the "<title>" form.' });
  }
  return csvRows(world.formResultsFile.text);
}

/**
 * Assert how many submissions the downloaded results hold (the rows after
 * the header row).
 *
 * Example #1: Then the downloaded results should hold 1 submission
 * Example #2: And the downloaded results should hold 2 submissions
 * Example #3: Then the downloaded results should hold 0 submissions
 * Example #4: And the downloaded results should hold 1 submission
 * Example #5: Then the downloaded results should hold 3 submissions
 *
 */
Then(/^the downloaded results should hold (\d+) submissions?$/, async function (expected) {
  const rows = downloaded(this);
  const count = Math.max(rows.length - 1, 0);
  if (count !== Number(expected)) {
    throw friendly({
      message: `Expected the downloaded results to hold ${expected} submission(s).`,
      cause: `the file ${this.formResultsFile.name} holds ${count} row(s) after its header`,
      hint: 'The download holds every submission of the form, by default, at the moment it was made.',
    });
  }
});

/**
 * Assert that the downloaded results have a column, by the label of the
 * field, or that a row of them holds a value, in a column or anywhere.
 *
 * Example #1: Then the downloaded results should have the column "Full name"
 * Example #2: And the downloaded results should have the column "Email address"
 * Example #3: Then the downloaded results should contain "Ada Lovelace"
 * Example #4: And the downloaded results should contain "ada@example.org" in the column "Email address"
 * Example #5: Then the downloaded results should not contain "Grace Hopper"
 *
 */
Then(/^the downloaded results should (?:have the column "([^"]*)"|(not )?contain "([^"]*)"(?: in the column "([^"]*)")?)$/, async function (column, notCase, value, inColumn) {
  const rows = downloaded(this);
  const header = (rows[0] || []).map(clean);
  const find = (name) => header.findIndex((h) => h.toLowerCase() === clean(name).toLowerCase());
  if (column != null) {
    if (find(column) < 0) throw friendly({ message: `The downloaded results have no column "${column}".`, cause: `their columns: ${header.join(', ')}`, hint: 'A column is named by the label of its field, as the download writes it by default.' });
    return;
  }
  let index = -1;
  if (inColumn != null) {
    index = find(inColumn);
    if (index < 0) throw friendly({ message: `The downloaded results have no column "${inColumn}".`, cause: `their columns: ${header.join(', ')}`, hint: 'A column is named by the label of its field.' });
  }
  const hit = rows.slice(1).some((r) => (index >= 0 ? [r[index] || ''] : r).some((cell) => clean(cell).includes(clean(value))));
  if (Boolean(notCase) === hit) {
    throw friendly({
      message: notCase ? `The downloaded results contain "${value}", which was not expected.` : `Expected the downloaded results to contain "${value}"${inColumn ? ` in the column "${inColumn}"` : ''}.`,
      cause: `${Math.max(rows.length - 1, 0)} submission(s) in ${this.formResultsFile.name}`,
      hint: 'A choice is written as the text of its option, the way the download writes it by default.',
    });
  }
});

/**
 * Assert that the session may not read the results of a form: its results
 * page answers "Access denied" (or the login form). The form is found at the
 * address its title gives, as an account without access cannot see the
 * forms overview.
 *
 * Example #1: Then I should not be able to read the results of the "Event registration" form
 * Example #2: And we should not be able to read the results of the "Feedback" form
 * Example #3: Then I should be able to read the results of the "Event registration" form
 * Example #4: And we should be able to read the results of the "Contact" form
 * Example #5: Then I should not be able to read the results of the "Contact" form
 *
 */
Then(/^(?:I|we) should( not)? be able to read the results of the "([^"]*)" form$/, async function (notCase, title) {
  const id = (this.formIds && this.formIds.get(title)) || machineName(title);
  await gotoUrl(this.page, new URL(`${ADMIN}/manage/${id}/results/submissions`, this.launchUrl.replace(/\/?$/, '/')).toString());
  const response = await getLastResponse(this);
  const status = response ? response.status : 0;
  const allowed = status === 200 && (await this.page.locator('form#user-login-form').count()) === 0;
  if (Boolean(notCase) === allowed) {
    const heading = clean((await this.page.locator('h1').allInnerTexts())[0]);
    throw friendly({
      message: notCase ? `The session may read the results of the "${title}" form, which was not expected.` : `Expected the session to read the results of the "${title}" form.`,
      cause: `its results page answered ${status}${heading ? ` ("${heading}")` : ''}`,
      hint: notCase ? 'The results are for accounts with the permission to view the submissions of the form; check the roles of the account.' : 'Log in as an account that may view the submissions of the form.',
    });
  }
});

module.exports = { csvRows };
