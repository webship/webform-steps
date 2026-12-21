'use strict';

// The form builder: a new form, its elements (with their options and the
// "Required" setting), a condition on an element, the elements of a form,
// the confirmation, and the email handlers. A form a scenario makes is
// removed after it (see webform-defaults.js); the steps that change a form
// are meant for those, so the test forms stay as the build made them.

const { When, Then } = require('@cucumber/cucumber');
const {
  ADMIN,
  wait,
  slowWait,
  letTimeoutGo,
  OWN_LENGTH,
  withinTimeLimit,
  clickLocator,
  setChecked,
  isTimeout,
  pollPage,
  budget,
  navigate,
  waitForPageLoad,
  friendly,
  clean,
  escapeRegExp,
  formId,
  formPageUrl,
  ajaxSettled,
  openDialog,
} = require('./webform-helpers');


/** Press a button of a form or a dialog by its label and wait for the answer: a new page, or the end of the AJAX. */
async function press(world, scope, label) {
  const button = scope.locator(`input[type="submit"][value="${label}"], button:text-is("${label}")`).filter({ visible: true }).first();
  const shown = await button.waitFor({ state: 'visible', timeout: wait(world, 'lookup') }).then(() => true, (error) => {
    if (!isTimeout(error)) throw error;
    return false;
  });
  if (!shown) {
    const labels = await scope.locator('input[type="submit"], button').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.value || e.textContent.trim())).catch(() => []);
    throw friendly({ message: `There is no "${label}" button here.`, cause: `the buttons are: ${labels.join(', ') || 'none'}`, hint: 'The form builder names its buttons "Save", "Save elements", "Add element".' });
  }
  const url = world.page.url();
  await clickLocator(world.page, button, label, { world });
  await ajaxSettled(world.page, wait(world));
  if (world.page.url() !== url) await waitForPageLoad(world.page, budget(world));
}

/** The row of an element on the Build page of the form on screen, by its title. */
async function elementRow(world, title) {
  const table = world.page.locator('table.webform-ui-elements-table, table[data-drupal-selector="edit-webform-ui-elements"]').first();
  try {
    await table.waitFor({ state: 'visible', timeout: wait(world) });
  } catch (error) {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: 'The Build page of a form is not on screen.', cause: world.page.url(), hint: 'Open it first: When I open the "Build" page of the "<title>" form.' });
  }
  const row = table.locator('tbody tr').filter({ has: world.page.locator('td:first-child').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(clean(title))}\\s*$`) }) }).first();
  if (!(await row.count())) {
    const titles = (await table.locator('tbody tr td:first-child').allInnerTexts()).map(clean).filter(Boolean);
    throw friendly({ message: `The form has no element titled "${title}".`, cause: `its elements: ${titles.join(', ') || 'none'}`, hint: 'An element is named by its title, as the Build page lists it.' });
  }
  return row;
}

/** The titles of the elements on the Build page on screen, in their order. */
async function elementTitles(world) {
  const table = world.page.locator('table.webform-ui-elements-table, table[data-drupal-selector="edit-webform-ui-elements"]').first();
  await table.waitFor({ state: 'visible', timeout: wait(world) });
  // The buttons of the form are a row of the table too; they are not an element a person adds.
  return (await table.locator('tbody tr:not(.webform-ui-element-type-webform_actions) td:first-child').allInnerTexts()).map(clean).filter(Boolean);
}

/**
 * Make a new form with the form builder, by its title, from the forms
 * overview's "Add webform" page: the machine name follows the title, and the
 * form opens on its Build page. The form is removed after the scenario.
 *
 * Example #1: When I make a new form titled "Suite survey"
 * Example #2: And I make a new form titled "Suite newsletter sign-up"
 * Example #3: When we make a new form titled "Suite job application"
 * Example #4: Given I make a new form titled "Suite event feedback"
 * Example #5: When we make a new form titled "Suite contact us"
 *
 */
When(/^(?:I|we) make a new form titled "([^"]*)"$/, async function (title) {
  await navigate(this, `${ADMIN}/add`);
  const form = this.page.locator('form.webform-add-form, form#webform-add-form, form[data-drupal-selector="webform-add-form"]').first();
  try {
    await form.waitFor({ state: 'visible', timeout: wait(this) });
  } catch (error) {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: 'The page that adds a form is not open.', cause: this.page.url(), hint: 'Log in as an account that may create forms (Given I am a logged in user with the "editor" user).' });
  }
  await form.locator('input[name="title"]').fill(title);
  // The machine name follows the title once the site has answered.
  const machine = form.locator('input[name="id"]');
  const named = await pollPage(this.page, (sel) => [...document.querySelectorAll(sel)].some((el) => el.value),
    'form.webform-add-form input[name="id"], form#webform-add-form input[name="id"], form[data-drupal-selector="webform-add-form"] input[name="id"]', wait(this, 'step'));
  if (!named) {
    throw friendly({ message: `The machine name of the form "${title}" did not follow its title.`, cause: this.page.url(), hint: 'The site works the machine name out from the title; check that the page has no error.' });
  }
  const id = await machine.inputValue();
  await press(this, form, 'Save');
  await this.page.waitForURL(new RegExp(`${ADMIN}/manage/${id}(?:[?#]|$)`), { timeout: wait(this) }).catch(letTimeoutGo);
  if (!new RegExp(`/manage/${id}(?:[?#]|$)`).test(this.page.url())) {
    const errors = (await this.page.locator('.messages--error').allInnerTexts()).map(clean).filter(Boolean);
    throw friendly({ message: `The form "${title}" was not made.`, cause: errors.length ? `the site says "${errors.join('", "')}"` : `the browser is on ${this.page.url()}`, hint: 'A title whose machine name is taken already is refused: give the form another title.' });
  }
  this.formsMade.push(id);
  (this.formIds || (this.formIds = new Map())).set(title, id);
});

/**
 * Add an element to the form whose Build page is on screen, the way the form
 * builder does it: "Add element", the element type by the name the builder
 * shows ("Text field", "Email", "Radios", "Select", "Checkboxes",
 * "Textarea", "Number"), its title, and for a type with options the options
 * (comma-separated texts). "required" ticks its "Required" box.
 *
 * Example #1: When I add a "Text field" element titled "Full name"
 * Example #2: And I add a required "Email" element titled "Email address"
 * Example #3: When I add a "Radios" element titled "Format" with the options "In person, Online"
 * Example #4: And we add a required "Select" element titled "Track" with the options "Design, Testing"
 * Example #5: When we add a "Textarea" element titled "Dietary needs"
 *
 */
When(/^(?:I|we) add an? (required )?"([^"]*)" element titled "([^"]*)"(?: with the options "([^"]*)")?$/, OWN_LENGTH, async function (required, type, title, options) {
  // Several pages and dialogs: longer than one step may take, bounded by worldParameters.forms.slowWait.
  return withinTimeLimit(slowWait(this), `Adding the "${title}" element`, async () => {
    const add = this.page.locator('a.webform-ajax-link, a.button').filter({ hasText: /^\s*\+?\s*Add element\s*$/ }).first();
    if (!(await add.count())) {
      throw friendly({ message: 'There is no "Add element" button on screen.', cause: this.page.url(), hint: 'Open the Build page of the form first: When I open the "Build" page of the "<title>" form.' });
    }
    await clickLocator(this.page, add, 'Add element', { world: this });
    let dialog = await openDialog(this.page, wait(this));
    if (!dialog) throw friendly({ message: 'The list of element types did not open.', cause: this.page.url(), hint: 'The list opens in a dialog of the Build page.' });
    const filter = dialog.locator('input[type="search"], input.webform-form-filter-text').first();
    if (await filter.count()) await filter.fill(type);
    const typeRow = dialog.locator('tr, .webform-ui-element-type-row, li').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(type)}\\b`, 'i') }).filter({ visible: true }).first();
    const pick = typeRow.locator('a, input[type="submit"], button').filter({ hasText: /Add element/i }).first();
    const pickAny = (await pick.count()) ? pick : dialog.locator('a').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(type)}\\s*$`, 'i') }).first();
    if (!(await pickAny.count())) {
      const types = (await dialog.locator('td:first-child, .webform-ui-element-type-label').allInnerTexts().catch(() => [])).map(clean).filter(Boolean).slice(0, 30);
      throw friendly({ message: `The form builder offers no element type "${type}".`, cause: `it offers ${types.join(', ')}`, hint: 'Name the type as the list shows it: "Text field", "Email", "Radios", "Select", "Checkboxes", "Textarea", "Number".' });
    }
    await clickLocator(this.page, pickAny, type, { world: this });
    await ajaxSettled(this.page, wait(this));
    dialog = await openDialog(this.page, wait(this));
    const scope = dialog || this.page.locator('form.webform-ui-element-form').first();
    await scope.locator('input[name="properties[title]"]').first().fill(title);
    // The key follows the title once the site has answered.
    const keyed = await pollPage(this.page, () => { const k = document.querySelector('input[name="key"]'); return !k || Boolean(k.value); }, null, wait(this, 'step'));
    if (!keyed) throw friendly({ message: `The key of the "${title}" element did not follow its title.`, cause: this.page.url(), hint: 'The site works the key out from the title; check that the dialog has no error.' });
    if (required) {
      // Ticked as a person ticks it: the box is in the dialog's "Form validation" section, which is closed at first,
      // so that section is opened with its summary, then the box is ticked with webship-js's setChecked.
      const box = scope.locator('input[name="properties[required]"]').first();
      if (await box.count()) {
        const section = scope.locator('details').filter({ has: box }).last();
        if ((await section.count()) && !(await section.evaluate((el) => el.open))) {
          await clickLocator(this.page, section.locator(':scope > summary'), 'Form validation', { world: this });
        }
        await setChecked(box, true, { timeout: wait(this, 'lookup') });
      }
    }
    if (options) {
      const texts = options.split(',').map(clean).filter(Boolean);
      const chooser = scope.locator('select[name="properties[options][options]"]').first();
      if (await chooser.count()) await chooser.selectOption('');
      for (let i = 0; i < texts.length; i += 1) {
        let values = scope.locator('input[placeholder="Enter value…"]');
        if ((await values.count()) <= i) {
          await press(this, scope, 'Add');
          values = scope.locator('input[placeholder="Enter value…"]');
        }
        await values.nth(i).fill(texts[i]);
        // The text of an option follows its value until a person changes it (the field is read-only till then).
        const textInputs = scope.locator('input[placeholder="Enter text…"]');
        if ((await textInputs.count()) > i && await textInputs.nth(i).isEditable()) await textInputs.nth(i).fill(texts[i]);
      }
    }
    await press(this, scope, 'Save');
    // What the dialog says when it stays is checked next, with its own message.
    await this.page.locator('.ui-dialog:visible').first().waitFor({ state: 'hidden', timeout: wait(this) }).catch(letTimeoutGo);
    await waitForPageLoad(this.page, budget(this));
    const errors = (await this.page.locator('.ui-dialog:visible .messages--error, .messages--error').allInnerTexts()).map(clean).filter(Boolean);
    if (errors.length) throw friendly({ message: `The "${title}" element was not added.`, cause: `the form builder says "${errors.join('", "')}"`, hint: 'An element with options needs at least one option.' });
    await elementRow(this, title);
  });
});

/**
 * Make an element of the form on screen required, or optional, with the
 * "Required" box of its row on the Build page, and save the elements.
 *
 * Example #1: When I make the "Full name" element required
 * Example #2: And I make the "Dietary needs" element optional
 * Example #3: When we make the "Email address" element required
 * Example #4: And we make the "Track" element optional
 * Example #5: When I make the "Format" element required
 *
 */
When(/^(?:I|we) make the "([^"]*)" element (required|optional)$/, async function (title, state) {
  const row = await elementRow(this, title);
  const box = row.locator('input[type="checkbox"][name$="[required]"]').first();
  if (!(await box.count())) throw friendly({ message: `The "${title}" element has no "Required" box on the Build page.`, hint: 'A container or a markup element cannot be required.' });
  if (state === 'required') await box.check(); else await box.uncheck();
  await press(this, this.page.locator('form.webform-edit-form, form').filter({ has: row }).first(), 'Save elements');
});

/**
 * Give an element of the form on screen a condition: it is shown only when
 * another element has a value. It is set in the element's "Conditions" tab,
 * with the condition builder (state "Visible", the other element, "Value
 * is", the value), and saved.
 *
 * Example #1: When I show the "Dietary needs" element only when "Format" is "In person"
 * Example #2: And we show the "Guests" element only when "Format" is "In person"
 * Example #3: When I show the "Company" element only when "Attending as" is "Business"
 * Example #4: And I show the "Dietary needs" element only when "Format" is "in_person"
 * Example #5: When we show the "Comments" element only when "Rating" is "Poor"
 *
 */
When(/^(?:I|we) show the "([^"]*)" element only when "([^"]*)" is "([^"]*)"$/, OWN_LENGTH, async function (title, other, value) {
  // Several pages and dialogs: longer than one step may take, bounded by worldParameters.forms.slowWait.
  return withinTimeLimit(slowWait(this), `The condition of the "${title}" element`, async () => {
    const row = await elementRow(this, title);
    const edit = row.locator('a').filter({ hasText: /^\s*Edit\s*$/ }).first();
    await clickLocator(this.page, (await edit.count()) ? edit : row.locator('td:first-child a').first(), `Edit of ${title}`, { world: this });
    await ajaxSettled(this.page, wait(this));
    const dialog = (await openDialog(this.page, wait(this))) || this.page.locator('form.webform-ui-element-form').first();
    const tab = dialog.locator('a, [role="tab"]').filter({ hasText: /^\s*Conditions\s*$/ }).first();
    if (await tab.count()) await clickLocator(this.page, tab, 'Conditions', { world: this });
    const state = dialog.locator('select[name$="[states][0][state]"]').first();
    try {
      await state.waitFor({ state: 'visible', timeout: wait(this) });
    } catch (error) {
      if (!isTimeout(error)) throw error;
      throw friendly({ message: `The condition builder of the "${title}" element is not on screen.`, cause: this.page.url(), hint: 'The "Conditions" tab of an element holds its conditional logic.' });
    }
    await state.selectOption('visible');
    const selector = dialog.locator('select[name$="[states][1][selector]"], select[name$="[states][0][selector]"]').last();
    const optionsText = await selector.locator('option').evaluateAll((os) => os.map((o) => ({ value: o.value, text: o.textContent.trim() })));
    const target = optionsText.find((o) => o.text.toLowerCase().startsWith(clean(other).toLowerCase() + ' [') || o.text.toLowerCase() === clean(other).toLowerCase());
    if (!target) throw friendly({ message: `The condition builder offers no element "${other}".`, cause: `it offers ${optionsText.map((o) => o.text).filter(Boolean).slice(0, 20).join(', ')}`, hint: 'Name the element the condition depends on by its title.' });
    await selector.selectOption(target.value);
    await ajaxSettled(this.page, wait(this));
    const trigger = dialog.locator('select[name$="[trigger]"]').last();
    await trigger.selectOption('value');
    const valueField = dialog.locator('[name$="[value]"]').filter({ visible: true }).last();
    const tag = await valueField.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'select') {
      const choices = await valueField.locator('option').evaluateAll((os) => os.map((o) => ({ value: o.value, text: o.textContent.trim() })));
      const choice = choices.find((c) => c.text === clean(value) || c.value === clean(value));
      await valueField.selectOption(choice ? choice.value : clean(value));
    } else {
      await valueField.fill(clean(value));
    }
    await press(this, dialog, 'Save');
    // What the dialog says when it stays is checked next, with its own message.
    await this.page.locator('.ui-dialog:visible').first().waitFor({ state: 'hidden', timeout: wait(this) }).catch(letTimeoutGo);
    await waitForPageLoad(this.page, budget(this));
  });
});

/**
 * Assert the elements of the form whose Build page is on screen, by their
 * titles, in their order (or, with "include", that they are among them).
 *
 * Example #1: Then the form should have the elements "Full name, Email address"
 * Example #2: And the form should have the elements "Full name, Email address, Format"
 * Example #3: Then the form should include the elements "Format"
 * Example #4: And the form should include the elements "Full name, Format"
 * Example #5: Then the form should have the elements "Name, Email, Subject, Message"
 *
 */
Then(/^the form should (have|include) the elements "([^"]*)"$/, async function (how, list) {
  const want = list.split(',').map(clean).filter(Boolean);
  const titles = await elementTitles(this);
  const ok = how === 'have' ? JSON.stringify(titles) === JSON.stringify(want) : want.every((t) => titles.includes(t));
  if (!ok) {
    throw friendly({
      message: how === 'have' ? `Expected the form to have the elements "${want.join(', ')}", in that order.` : `Expected the form to include the elements "${want.join(', ')}".`,
      cause: `its Build page lists ${titles.length ? `"${titles.join(', ')}"` : 'no element'}`,
      hint: 'An element is named by its title; the buttons of the form are not elements.',
    });
  }
});

/**
 * Assert that an element of the form whose Build page is on screen is
 * required, or not, as the "Required" box of its row says.
 *
 * Example #1: Then the "Full name" element should be required
 * Example #2: And the "Dietary needs" element should not be required
 * Example #3: Then the "Email address" element should be required
 * Example #4: And the "Track" element should not be required
 * Example #5: Then the "Format" element should be required
 *
 */
Then(/^the "([^"]*)" element should( not)? be required$/, async function (title, notCase) {
  const row = await elementRow(this, title);
  const box = row.locator('input[type="checkbox"][name$="[required]"]').first();
  const checked = (await box.count()) ? await box.isChecked() : false;
  if (Boolean(notCase) === checked) {
    throw friendly({ message: notCase ? `The "${title}" element is required, which was not expected.` : `Expected the "${title}" element to be required.`, cause: `its "Required" box is ${checked ? 'ticked' : 'not ticked'}`, hint: 'Save the elements after changing the box: When I make the "<title>" element required.' });
  }
});

/**
 * Set the confirmation of a form to a message shown on the form's page after
 * a send, with its text, on the form's "Confirmation settings" page.
 *
 * Example #1: When I set the confirmation of the "Suite survey" form to the message "Thanks, we read every answer."
 * Example #2: And we set the confirmation of the "Suite survey" form to the message "Thank you."
 * Example #3: When I set the confirmation of the "Suite contact us" form to the message "We will write back."
 * Example #4: And I set the confirmation of the "Suite survey" form to the message "Saved."
 * Example #5: When we set the confirmation of the "Suite newsletter sign-up" form to the message "You are on the list."
 *
 */
When(/^(?:I|we) set the confirmation of the "([^"]*)" form to the message "([^"]*)"$/, async function (title, message) {
  const id = await formId(this, title);
  await navigate(this, formPageUrl(id, 'confirmation settings'));
  const form = this.page.locator('form').filter({ has: this.page.locator('input[name="confirmation_type"]') }).first();
  await setChecked(form.locator('input[name="confirmation_type"][value="message"]'), true, { timeout: wait(this, 'lookup') });
  await ajaxSettled(this.page, wait(this));
  const editor = form.locator('[data-drupal-selector="edit-confirmation-message-value"], textarea[name="confirmation_message[value]"]').first();
  const ck = form.locator('.ck-editor__editable').first();
  if (await ck.count()) {
    // Written through the editor's own API (rule 3.6 of the steps standard), never through the DOM.
    await ck.evaluate((el, text) => { el.ckeditorInstance.setData(`<p>${text}</p>`); }, message);
  } else {
    await editor.fill(message);
  }
  await press(this, form, 'Save');
  const ok = await this.page.locator('.messages--status').count();
  if (!ok) {
    const errors = (await this.page.locator('.messages--error').allInnerTexts()).map(clean).filter(Boolean);
    throw friendly({ message: `The confirmation of the "${title}" form was not saved.`, cause: errors.join(', ') || this.page.url(), hint: 'The account must be allowed to edit the form.' });
  }
});

/**
 * Add an email handler to a form on its "Emails / Handlers" page: the email
 * goes to an address (or to the address a visitor gives in a field, by the
 * field's title), with a subject. The handler sends after each send of the
 * form; the mail steps read it in the mail catcher.
 *
 * Example #1: When I add an email handler to the "Suite survey" form sending to "team@example.com" with the subject "New answer"
 * Example #2: And I add an email handler to the "Suite survey" form sending to the "Email address" field with the subject "Thank you"
 * Example #3: When we add an email handler to the "Suite contact us" form sending to "office@example.org" with the subject "Contact"
 * Example #4: And we add an email handler to the "Suite survey" form sending to the "Email" field with the subject "Your answer"
 * Example #5: When I add an email handler to the "Suite newsletter sign-up" form sending to "news@example.com" with the subject "Sign-up"
 *
 */
When(/^(?:I|we) add an email handler to the "([^"]*)" form sending to (?:"([^"]*)"|the "([^"]*)" field) with the subject "([^"]*)"$/, OWN_LENGTH, async function (title, address, field, subject) {
  // Several pages and dialogs: longer than one step may take, bounded by worldParameters.forms.slowWait.
  return withinTimeLimit(slowWait(this), `Adding the email handler to the "${title}" form`, async () => {
    const id = await formId(this, title);
    await navigate(this, `${ADMIN}/manage/${id}/handlers/add/email`);
    const form = this.page.locator('form.webform-handler-form, form[data-drupal-selector="webform-handler-form"], form').filter({ has: this.page.locator('[name^="settings[to_mail]"]') }).first();
    try {
      await form.waitFor({ state: 'visible', timeout: wait(this) });
    } catch (error) {
      if (!isTimeout(error)) throw error;
      throw friendly({ message: `The email handler of the "${title}" form could not be added.`, cause: this.page.url(), hint: 'The account must be allowed to edit the form.' });
    }
    const toSelect = form.locator('select[name="settings[to_mail][select]"]').first();
    if (field) {
      const options = await toSelect.locator('option').evaluateAll((os) => os.map((o) => ({ value: o.value, text: o.textContent.trim() })));
      const pick = options.find((o) => o.text.toLowerCase().startsWith(clean(field).toLowerCase()));
      if (!pick) throw friendly({ message: `The "To email" of the handler offers no field "${field}".`, cause: `it offers ${options.map((o) => o.text).join(', ')}`, hint: 'Only an email field of the form can be an address to send to.' });
      await toSelect.selectOption(pick.value);
    } else {
      await toSelect.selectOption('_other_');
      await form.locator('input[name="settings[to_mail][other]"]').fill(address);
    }
    const subjectSelect = form.locator('select[name="settings[subject][select]"]').first();
    await subjectSelect.selectOption('_other_');
    await form.locator('input[name="settings[subject][other]"]').fill(subject);
    await press(this, form, 'Save');
    await this.page.waitForURL(/\/handlers(?:[?#]|$)/, { timeout: wait(this) }).catch(letTimeoutGo);
    if (!/\/handlers(?:[?#]|$)/.test(new URL(this.page.url()).pathname)) {
      const errors = (await this.page.locator('.messages--error').allInnerTexts()).map(clean).filter(Boolean);
      throw friendly({ message: `The email handler of the "${title}" form was not saved.`, cause: errors.join(', ') || this.page.url(), hint: 'A handler needs an address to send to.' });
    }
  });
});

/**
 * Assert the handlers of a form, as its "Emails / Handlers" page lists them,
 * by their title.
 *
 * Example #1: Then the "Event registration" form should have the handler "Confirmation email"
 * Example #2: And the "Event registration" form should have the handler "Notification email"
 * Example #3: Then the "Suite survey" form should have the handler "Email"
 * Example #4: And the "Contact" form should not have the handler "Notification email"
 * Example #5: Then the "Feedback" form should not have the handler "Email"
 *
 */
Then(/^the "([^"]*)" form should( not)? have the handler "([^"]*)"$/, async function (title, notCase, handler) {
  const id = await formId(this, title);
  await navigate(this, formPageUrl(id, 'handlers'));
  const titles = (await this.page.locator('table tbody tr td:first-child').allInnerTexts()).map((t) => clean(t.split('\n')[0]));
  const has = titles.some((t) => t === clean(handler) || t.startsWith(`${clean(handler)} `));
  if (Boolean(notCase) === has) {
    throw friendly({ message: notCase ? `The "${title}" form has the handler "${handler}", which was not expected.` : `Expected the "${title}" form to have the handler "${handler}".`, cause: `its handlers: ${titles.join(', ') || 'none'}`, hint: 'A handler is named by its title on the "Emails / Handlers" page.' });
  }
});

module.exports = { elementRow, elementTitles, press };
