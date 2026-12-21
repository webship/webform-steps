'use strict';

// A form as a visitor meets it: opening it, the fields it marks as required,
// the fields a condition shows or hides, the pages of a form with several
// pages and its preview, sending it, the messages of a refused send, and the
// confirmation. Filling the fields is webship-js's own (`I fill in "Full name"
// with "Ada"`, `I select "Design" from "Track"`, `I check "Workshop"`,
// `I choose the radio button "In person"`).

const { When, Then } = require('@cucumber/cucumber');
const {
  wait,
  letTimeoutGo,
  clickLocator,
  isTimeout,
  pollPage,
  budget,
  navigate,
  waitForPageLoad,
  friendly,
  clean,
  escapeRegExp,
  machineName,
  formPath,
  formId,
  rememberSubmissions,
} = require('./webform-helpers');

const FORM = 'form.webform-submission-form';

/** The form on screen, or a readable failure. */
async function formOnScreen(world, what = 'a form') {
  const form = world.page.locator(FORM).first();
  try {
    await form.waitFor({ state: 'visible', timeout: wait(world) });
  } catch (error) {
    if (!isTimeout(error)) throw error;
    throw friendly({
      message: `Expected ${what} on screen.`,
      cause: `${world.page.url()} shows no form of the form builder (${FORM})`,
      hint: 'Open the form first: When I open the "<title>" form.',
    });
  }
  return form;
}

/** The machine name of the form on screen, from its form_id (webform_submission_<id>_add_form, or _<entity>_<n>_add_form). */
async function idOnScreen(world) {
  const form = await formOnScreen(world);
  const formIdValue = (await form.locator('input[name="form_id"]').first().getAttribute('value').catch(() => '')) || '';
  const m = formIdValue.match(/^webform_submission_(.+?)(?:_[a-z_]+_\d+)?_(?:add|edit|test)_form$/);
  return m ? m[1] : '';
}

/**
 * The wrapper of a field of the form on screen, by the label a person reads:
 * the label of the field, or the legend of a group of radios or checkboxes.
 */
async function fieldWrapper(world, label) {
  const form = await formOnScreen(world);
  const name = new RegExp(`^\\s*${escapeRegExp(clean(label))}\\s*\\*?\\s*$`, 'i');
  const byLabel = form.locator('.js-form-item, .js-form-wrapper, fieldset').filter({
    has: world.page.locator(':scope > label, :scope > legend, :scope > legend span, :scope > .fieldset__legend span, :scope > legend .fieldset-legend, :scope > .form-item__label').filter({ hasText: name }),
  });
  if (await byLabel.count()) return byLabel.first();
  const labels = await form.locator('label, legend').allInnerTexts().catch(() => []);
  throw friendly({
    message: `The form has no field "${label}".`,
    cause: `its fields are: ${[...new Set(labels.map(clean).filter(Boolean))].join(', ')}`,
    hint: 'Name a field by the label a person reads above it (the legend of a group of radios or checkboxes).',
  });
}

/**
 * Open a form as its visitors do, by its title: at the address the form
 * builder gives it (/form/<machine name, with dashes>), the machine name
 * worked out from the title as the builder does. When that address is not a
 * form (a form whose machine name was changed), the forms overview is asked,
 * which needs an account that may see it.
 *
 * Example #1: When I open the "Event registration" form
 * Example #2: Given I am on the "Contact" form
 * Example #3: And we open the "Feedback" form
 * Example #4: Given we are on the "Event registration" form
 * Example #5: When I open the "Contact" form
 *
 */
When(/^(?:(?:I|we) open|(?:I am|we are) on) the "([^"]*)" form$/, async function (title) {
  await navigate(this, formPath(machineName(title)));
  if (await this.page.locator(FORM).count()) return;
  const id = await formId(this, title).catch(() => '');
  if (id) {
    await navigate(this, formPath(id));
    if (await this.page.locator(FORM).count()) return;
  }
  const text = clean((await this.page.locator('h1').allInnerTexts())[0]);
  throw friendly({
    message: `The "${title}" form is not at ${formPath(id || machineName(title))}.`,
    cause: text ? `the page says "${text}"` : `${this.page.url()} shows no form`,
    hint: 'A closed form, a form the account may not send, or a form with another address shows no form. Log in as an account that may see the forms overview when the machine name differs from the title.',
  });
});

/**
 * Send the form on screen with its submit button, whatever its label
 * ("Submit", "Register", "Send message"), and wait for the answer of the
 * site. A required field left empty can be refused by the browser itself,
 * before anything is sent: the step then records the fields the browser
 * refused, for the steps that read the messages.
 *
 * Example #1: When I send the form
 * Example #2: And I send the form
 * Example #3: When we send the form
 * Example #4: And we send the form
 * Example #5: Then I send the form
 *
 */
When(/^(?:I|we) send the form$/, async function () {
  const form = await formOnScreen(this);
  const id = await idOnScreen(this);
  if (id) await rememberSubmissions(this, id);
  const button = form.locator('.webform-button--submit, [data-drupal-selector="edit-actions-submit"], [data-drupal-selector="edit-submit"]').filter({ visible: true }).first();
  if (!(await button.count())) {
    const buttons = await form.locator('input[type="submit"], button').allInnerTexts().catch(() => []);
    throw friendly({
      message: 'The form on screen has no submit button.',
      cause: buttons.length ? `its buttons: ${buttons.map(clean).join(', ')}` : 'it has no button',
      hint: 'On a form with several pages, go to its last page first: When I go to the next page of the form.',
    });
  }
  this.formRefusedByBrowser = await form.evaluate((el) => (el.noValidate || el.checkValidity()) ? [] : [...el.elements]
    .filter((c) => c.willValidate && !c.validity.valid)
    .map((c) => ({ name: c.name, message: c.validationMessage })));
  if (this.formRefusedByBrowser.length) {
    await clickLocator(this.page, button, 'Submit', { world: this });
    return;
  }
  await Promise.all([
    this.page.waitForLoadState('domcontentloaded', { timeout: wait(this) }),
    clickLocator(this.page, button, 'Submit', { world: this }),
  ]);
  await waitForPageLoad(this.page, budget(this));
});

/**
 * Go to the next or the previous page of a form with several pages, or to
 * its preview, with the button the form shows for it, and wait until that
 * page is on screen.
 *
 * Example #1: When I go to the next page of the form
 * Example #2: And I go to the previous page of the form
 * Example #3: When I go to the preview of the form
 * Example #4: And we go to the next page of the form
 * Example #5: When we go to the preview of the form
 *
 */
When(/^(?:I|we) go to the (next page|previous page|preview) of the form$/, async function (where) {
  const form = await formOnScreen(this);
  const id = await idOnScreen(this);
  if (id) await rememberSubmissions(this, id);
  const classes = { 'next page': '.webform-button--next', 'previous page': '.webform-button--previous', preview: '.webform-button--preview' };
  const button = form.locator(classes[where]).filter({ visible: true }).first();
  if (!(await button.count())) {
    throw friendly({
      message: `The form on screen has no button to its ${where}.`,
      cause: `${this.page.url()} shows the page "${clean((await form.locator('.webform-progress .is-active .progress-title').allInnerTexts())[0]) || 'unknown'}"`,
      hint: 'Only a form with several pages has these buttons; a form shows the preview button on its last page when its preview is on.',
    });
  }
  const before = await form.getAttribute('data-webform-wizard-current-page').catch(() => null);
  await Promise.all([
    this.page.waitForLoadState('domcontentloaded', { timeout: wait(this) }),
    clickLocator(this.page, button, where, { world: this }),
  ]);
  await waitForPageLoad(this.page, budget(this));
  // Until the form shows another page, or says why not; the page on screen is checked by the next step.
  await pollPage(this.page, (was) => {
    const f = document.querySelector('form.webform-submission-form');
    return !f || f.getAttribute('data-webform-wizard-current-page') !== was || Boolean(document.querySelector('.messages--error, [role="alert"] .messages__item'));
  }, before, wait(this));
});

/**
 * Assert the page of a form with several pages that is on screen, by its
 * title as the progress bar of the form names it (the preview is "Preview").
 *
 * Example #1: Then the form should be on the "Your rating" page
 * Example #2: And the form should be on the "Your comments" page
 * Example #3: Then the form should be on the "Preview" page
 * Example #4: And the form should not be on the "Your rating" page
 * Example #5: Then the form should not be on the "Preview" page
 *
 */
Then(/^the form should( not)? be on the "([^"]*)" page$/, async function (notCase, title) {
  await formOnScreen(this);
  const active = this.page.locator('.webform-progress .is-active .progress-title, .webform-progress-bar .is-active .webform-progress-bar__page-title').first();
  await active.waitFor({ state: 'attached', timeout: wait(this, 'lookup') }).catch(letTimeoutGo);
  const shown = clean(((await active.allInnerTexts())[0] || '').replace(/^(Current|Completed)\s*/i, ''));
  if (Boolean(notCase) === (shown.toLowerCase() === clean(title).toLowerCase())) {
    throw friendly({
      message: notCase ? `The form is on the "${title}" page, which was not expected.` : `Expected the form on the "${title}" page.`,
      cause: shown ? `its progress bar marks "${shown}" as the current page` : 'the form shows no progress bar of its pages',
      hint: 'A page is named by its title in the progress bar above the form; a refused page stays on screen with its messages.',
    });
  }
});

/**
 * Assert that a field of the form on screen is marked as required (the mark
 * after its label, and the required state of its control), or is not.
 *
 * Example #1: Then the "Full name" field should be required
 * Example #2: And the "Email address" field should be required
 * Example #3: Then the "Dietary needs" field should not be required
 * Example #4: And the "How will you attend?" field should be required
 * Example #5: Then the "Track" field should not be required
 *
 */
Then(/^the "([^"]*)" field should( not)? be required$/, async function (label, notCase) {
  const wrapper = await fieldWrapper(this, label);
  const required = await wrapper.evaluate((el) => Boolean(
    el.querySelector(':scope > label.form-required, :scope > legend .form-required, :scope > legend.form-required, :scope > .fieldset__legend .form-required, :scope > label.js-form-required')
    || el.querySelector('[required], [aria-required="true"]')
    || el.classList.contains('required') || el.classList.contains('form-required')
  ));
  if (Boolean(notCase) === required) {
    throw friendly({
      message: notCase ? `The "${label}" field is required, which was not expected.` : `Expected the "${label}" field to be required.`,
      cause: required ? 'its label carries the required mark' : 'its label carries no required mark and its control is not required',
      hint: 'In the form builder, a field is made required with the "Required" box of its row on the Build page, or in its settings.',
    });
  }
});

/**
 * Assert that a field of the form on screen is shown or hidden, the way the
 * form's conditions leave it after the visitor's last answer. The step waits
 * for the condition to apply.
 *
 * Example #1: Then the "Dietary needs" field should be shown
 * Example #2: And the "Dietary needs" field should be hidden
 * Example #3: Then the "Comments" field should be shown
 * Example #4: And the "Guests" field should be shown
 * Example #5: Then the "Dietary needs" field should be hidden
 *
 */
Then(/^the "([^"]*)" field should be (shown|hidden)$/, async function (label, state) {
  const wrapper = await fieldWrapper(this, label);
  try {
    await wrapper.waitFor({ state: state === 'shown' ? 'visible' : 'hidden', timeout: wait(this) });
  } catch (error) {
    if (!isTimeout(error)) throw error;
    throw friendly({
      message: `Expected the "${label}" field to be ${state}.`,
      cause: `it is ${state === 'shown' ? 'hidden' : 'shown'} after ${Math.round(wait(this) / 1000)} seconds`,
      hint: 'A condition of the form shows or hides a field after the answer it depends on: answer that field first, with the value the condition names.',
    });
  }
});

/** The messages of a refused send for a field: its inline error, the error messages that name it, or the browser's own. */
async function fieldErrors(world, label, wrapper) {
  const inline = await wrapper.locator('.form-item--error-message, .form-item__error-message, .webform-element-error').allInnerTexts().catch(() => []);
  const all = await world.page.locator('[data-drupal-messages] .messages--error, .messages--error, [role="alert"]').allInnerTexts().catch(() => []);
  const lines = all.flatMap((t) => t.split('\n')).map(clean).filter((t) => t && !/^error message$/i.test(t));
  const named = lines.filter((t) => t.toLowerCase().includes(clean(label).toLowerCase()));
  const browser = await wrapper.evaluate((el) => [...el.querySelectorAll('input, select, textarea')].filter((c) => c.willValidate && !c.validity.valid).map((c) => c.validationMessage)).catch(() => []);
  return { inline: inline.map(clean).filter(Boolean), named, all: lines, browser: browser.filter(Boolean) };
}

/**
 * Assert the message the site, or the browser, gives for a field after a
 * refused send: its message under the field, an error message at the top of
 * the page that names it, or, when the browser refused the form before
 * sending it, the browser's own message for the field. The expected text is
 * a part of the message; without it the step asserts there is one.
 *
 * Example #1: Then the "Full name" field should show the error "Full name field is required."
 * Example #2: And the "Email address" field should show the error "Please give an email address we can write to."
 * Example #3: Then the "Guests" field should show an error
 * Example #4: And the "Full name" field should not show an error
 * Example #5: Then the "How will you attend?" field should show the error "is required"
 *
 */
Then(/^the "([^"]*)" field should (?:show the error "([^"]*)"|(not )?show an error)$/, async function (label, expected, notCase) {
  const wrapper = await fieldWrapper(this, label);
  // The page loaded; what it says is read next.
  await pollPage(this.page, () => document.readyState === 'complete', null, wait(this));
  const errors = await fieldErrors(this, label, wrapper);
  const mine = [...errors.inline, ...errors.named, ...errors.browser];
  if (notCase) {
    if (mine.length) throw friendly({ message: `The "${label}" field shows an error, which was not expected.`, cause: `it reads "${mine[0]}"`, hint: 'Fill the field with a value the form accepts before sending it.' });
    return;
  }
  const ok = expected == null ? mine.length > 0 : mine.some((t) => t.toLowerCase().includes(expected.toLowerCase()));
  if (!ok) {
    throw friendly({
      message: expected == null ? `Expected an error for the "${label}" field.` : `Expected the error "${expected}" for the "${label}" field.`,
      cause: mine.length ? `its error reads "${mine.join('" and "')}"` : (errors.all.length ? `the page's errors are "${errors.all.join('", "')}"` : 'the page shows no error'),
      hint: 'Send the form first (When I send the form). A browser that refuses an empty required field shows its own words, which differ between browsers; the site\'s own message comes when the browser lets the form through.',
    });
  }
});

/**
 * Assert that the last send did not go through: the form is still on screen
 * and no confirmation was shown, because the browser or the site refused it.
 *
 * Example #1: Then the form should not have been sent
 * Example #2: And the form should not have been sent
 * Example #3: Then the form should have been refused
 * Example #4: And the form should have been refused
 * Example #5: Then the form should not have been sent
 *
 */
Then(/^the form should (?:not have been sent|have been refused)$/, async function () {
  await formOnScreen(this, 'the form, still on screen after it was refused,');
  const confirmed = await this.page.locator('.webform-confirmation').count();
  const errors = await this.page.locator('.messages--error, .form-item--error-message, .error').count();
  const refused = (this.formRefusedByBrowser && this.formRefusedByBrowser.length) || errors > 0;
  if (confirmed || !refused) {
    throw friendly({
      message: 'Expected the form to be refused.',
      cause: confirmed ? 'the page shows the confirmation of a sent form' : 'the form is on screen without an error message, and the browser refused nothing',
      hint: 'Leave a required field empty, or give a value the field does not accept, then send the form.',
    });
  }
});

/**
 * Assert the confirmation the form gives after a send: a confirmation
 * message on the page (or on the confirmation page the form goes to), with
 * the expected text in it. Without a text, any confirmation will do.
 *
 * Example #1: Then the form should confirm "Thank you for registering, Ada Lovelace."
 * Example #2: And the form should confirm "Your feedback was received."
 * Example #3: Then the form should confirm the send
 * Example #4: And the form should confirm "New submission added to Contact."
 * Example #5: Then the form should confirm the send
 *
 */
Then(/^the form should confirm (?:"([^"]*)"|the send)$/, async function (expected) {
  const candidates = this.page.locator('.webform-confirmation__message, .webform-confirmation, [data-drupal-messages] .messages--status, .messages--status');
  try {
    await candidates.first().waitFor({ state: 'visible', timeout: wait(this) });
  } catch (error) {
    // A wait that ran out falls through to the failure below, with what the page says.
    letTimeoutGo(error);
  }
  const texts = (await candidates.allInnerTexts().catch(() => [])).map(clean).filter(Boolean);
  const ok = expected == null ? texts.length > 0 : texts.some((t) => t.includes(clean(expected)));
  if (!ok) {
    const errors = (await this.page.locator('.messages--error').allInnerTexts().catch(() => [])).map(clean).filter(Boolean);
    throw friendly({
      message: expected == null ? 'Expected the confirmation of a sent form.' : `Expected the confirmation "${expected}".`,
      cause: texts.length ? `the page confirms "${texts.join('" and "')}"` : (errors.length ? `the page shows the errors "${errors.join('", "')}"` : `${this.page.url()} shows no confirmation`),
      hint: 'A refused send shows the form again with its errors; the confirmation names a value only as the form\'s confirmation settings say.',
    });
  }
});

/**
 * Assert that the form went to its confirmation page after the send (the
 * page type of confirmation), titled as the form's settings say.
 *
 * Example #1: Then I should be on the confirmation page of the form
 * Example #2: And we should be on the confirmation page of the form
 * Example #3: Then I should be on the confirmation page "Thank you for your feedback"
 * Example #4: And we should be on the confirmation page "Thank you for your feedback"
 * Example #5: Then I should be on the confirmation page of the form
 *
 */
Then(/^(?:I|we) should be on the confirmation page(?: of the form| "([^"]*)")$/, async function (title) {
  await this.page.waitForURL(/\/confirmation(?:[?#]|$)/, { timeout: wait(this) }).catch(letTimeoutGo);
  const url = new URL(this.page.url());
  const heading = clean((await this.page.locator('h1').allInnerTexts())[0]);
  if (!/\/confirmation$/.test(url.pathname) || (title && heading !== clean(title))) {
    throw friendly({
      message: `Expected the confirmation page${title ? ` "${title}"` : ''} of the form.`,
      cause: `the browser is on ${url.pathname}${heading ? ` ("${heading}")` : ''}`,
      hint: 'Only a form whose confirmation type is "Page" goes to a page of its own; the others show their confirmation on the form\'s page.',
    });
  }
});

/**
 * Assert what the preview of a form shows for a field, before it is sent.
 *
 * Example #1: Then the preview should show "Comments" as "A good day."
 * Example #2: And the preview should show "How was the day?" as "Excellent"
 * Example #3: Then the preview should not show "Comments"
 * Example #4: And the preview should show "Comments" as "Well organised"
 * Example #5: Then the preview should not show "How was the day?"
 *
 */
Then(/^the preview should (?:show "([^"]*)" as "([^"]*)"|not show "([^"]*)")$/, async function (label, value, absent) {
  const preview = this.page.locator('.webform-preview, .webform-submission-data').first();
  try {
    await preview.waitFor({ state: 'visible', timeout: wait(this) });
  } catch (error) {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: 'The form shows no preview.', cause: `${this.page.url()} shows the form without its preview`, hint: 'Go to the preview first: When I go to the preview of the form.' });
  }
  const items = await preview.locator('.webform-element').evaluateAll((els) => els.map((el) => {
    const title = el.querySelector('.webform-element--title, label, legend');
    const titleText = title ? title.textContent : '';
    return { title: titleText.replace(/\s+/g, ' ').trim(), text: el.textContent.replace(titleText, '').replace(/\s+/g, ' ').trim() };
  }));
  const name = clean(label || absent).toLowerCase();
  const item = items.find((i) => i.title.toLowerCase() === name);
  if (absent) {
    if (item) throw friendly({ message: `The preview shows "${absent}", which was not expected.`, cause: `it shows it as "${item.text}"`, hint: 'A preview leaves out a field the visitor left empty.' });
    return;
  }
  if (!item || !item.text.includes(clean(value))) {
    throw friendly({
      message: `Expected the preview to show "${label}" as "${value}".`,
      cause: item ? `it shows "${item.text}"` : `it shows ${items.map((i) => `"${i.title}"`).join(', ') || 'nothing'}`,
      hint: 'The preview shows each answered field by its label, with the visitor\'s answer.',
    });
  }
});

module.exports = { FORM, formOnScreen, idOnScreen, fieldWrapper };
