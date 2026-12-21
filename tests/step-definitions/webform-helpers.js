'use strict';

// Shared helpers of the forms pack. Not a step file.

const {
  friendly, waitForPageLoad, gotoUrl, waitBudget, clickLocator, fillLocator, setChecked, isTimeout, pollPage,
  OWN_LENGTH, withinTimeLimit,
} = require('webship-js/tests/step-definitions/webship');
const { getLastResponse } = require('webship-js/tests/step-definitions/response.steps');
const {
  WAIT_TIMEOUT,
  budget,
  joinUrl,
  navigate,
  resolveUser,
  robustClick,
} = require('@webship-js/drupal-core-steps/tests/step-definitions/drupal-helpers');

// Waits: every length comes from the configuration. `wait(world, kind)` is webship-js's waitBudget
// (worldParameters.timeouts.lookup / .step / .page; WEBSHIP_WAIT_LOOKUP, _STEP, _PAGE win). A flow of the form
// builder through several dialogs, a download of the results and the cleanup after a scenario take longer than one
// step may (45 s): they run with OWN_LENGTH, bounded by `slowWait(world)` (worldParameters.forms.slowWait, seconds;
// WEBFORM_SLOW_WAIT wins; the page length by default). WAIT_TIMEOUT stays exported (deprecated): the Drupal Core
// pack's, from the same configuration.

/** The configured length (ms) of a wait of a kind ("lookup", "step", "page"), for the World of the step. */
function wait(world, kind = 'page') {
  return waitBudget(world, kind);
}

/** The length (ms) of a slow flow: worldParameters.forms.slowWait (seconds), WEBFORM_SLOW_WAIT, else the page length. */
function slowWait(world) {
  const forms = (world && world.parameters && world.parameters.forms) || {};
  const seconds = Number(process.env.WEBFORM_SLOW_WAIT) || Number(forms.slowWait);
  return seconds > 0 ? seconds * 1000 : waitBudget(world, 'page');
}

/** Lets a wait that ran out go (what was waited for is checked next, with its own message); any other error fails. */
function letTimeoutGo(error) {
  if (!isTimeout(error)) throw error;
}

const ADMIN = '/admin/structure/webform';

/** The pages of a form in the administration, by the name a person reads on its tab, lower case. */
const FORM_PAGES = {
  build: '',
  elements: '',
  view: '/../../../../form/{alias}',
  test: '/test',
  settings: '/settings',
  'general settings': '/settings',
  'form settings': '/settings/form',
  'submissions settings': '/settings/submissions',
  'confirmation settings': '/settings/confirmation',
  confirmation: '/settings/confirmation',
  'emails / handlers': '/handlers',
  handlers: '/handlers',
  emails: '/handlers',
  results: '/results/submissions',
  submissions: '/results/submissions',
  download: '/results/download',
  'clear results': '/results/clear',
};

/** A string safe inside a RegExp. */
function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whitespace folded, ends trimmed. */
function clean(text) {
  return String(text || '').replace(/\s+/g, ' ').trim();
}

/** The machine name a form gets from its title when nobody changes it: lower case, words joined by "_". */
function machineName(title) {
  return clean(title).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32).replace(/_+$/, '');
}

/** The address a form is served at by default: /form/<machine name with dashes>. */
function formPath(id) {
  return `/form/${String(id).replace(/_/g, '-')}`;
}

/**
 * The machine name of a form, by its title, from the forms overview
 * (`/admin/structure/webform`): the session must be one that may see it. A
 * title that is already a machine name of the overview is taken as it is.
 */
async function formId(world, title, page = world.page) {
  const remembered = (world.formIds || (world.formIds = new Map())).get(title);
  if (remembered) return remembered;
  const url = joinUrl(world.launchUrl, `${ADMIN}?search=${encodeURIComponent(title)}`);
  await gotoUrl(page, url);
  const rows = await page.locator('table tbody tr').evaluateAll((trs) => trs.map((tr) => {
    const link = tr.querySelector('a[href*="/admin/structure/webform/manage/"]');
    const titleCell = tr.querySelector('td');
    const href = link ? link.getAttribute('href') : '';
    const m = href.match(/\/admin\/structure\/webform\/manage\/([a-z0-9_]+)/);
    const titleLink = tr.querySelector('td a');
    return { id: m ? m[1] : '', title: (titleLink ? titleLink.textContent : (titleCell ? titleCell.textContent : '')).replace(/\s+/g, ' ').trim() };
  })).catch(() => []);
  const hit = rows.find((r) => r.id && r.title === clean(title)) || rows.find((r) => r.id === title);
  if (!hit) {
    const status = await page.evaluate(() => document.title).catch(() => '');
    throw friendly({
      message: `The forms overview lists no form titled "${title}".`,
      cause: rows.length ? `it lists ${rows.map((r) => `"${r.title}"`).join(', ')}` : `${page.url()} ("${status}") lists no forms`,
      hint: 'Log in first as an account that may see the forms overview (Given I am a logged in user with the "admin" user), and check the title of the form.',
    });
  }
  world.formIds.set(title, hit.id);
  return hit.id;
}

/** The address of a page of a form in the administration, by the page's name. */
function formPageUrl(id, pageName) {
  const key = clean(pageName).toLowerCase();
  if (!(key in FORM_PAGES)) {
    throw friendly({
      message: `A form has no page named "${pageName}".`,
      hint: `Use one of: ${Object.keys(FORM_PAGES).map((k) => `"${k}"`).join(', ')}.`,
    });
  }
  if (key === 'view') return formPath(id);
  return `${ADMIN}/manage/${id}${FORM_PAGES[key]}`;
}

/**
 * Wait for the AJAX of the page to finish: jQuery's active requests, and Drupal's throbbers gone, with webship-js's
 * `pollPage`. Gives whether it finished; it never throws, as what the AJAX changes is checked next, with its own
 * message.
 */
async function ajaxSettled(page, timeout = WAIT_TIMEOUT) {
  return pollPage(page, () => {
    const jq = window.jQuery;
    const active = jq && typeof jq.active === 'number' ? jq.active : 0;
    return active === 0 && !document.querySelector('.ajax-progress, .ajax-progress-throbber, .ajax-progress-fullscreen');
  }, null, timeout);
}

/** The open dialog of the page (a modal or the off-canvas tray), or null. */
async function openDialog(page, timeout = WAIT_TIMEOUT) {
  const dialog = page.locator('.ui-dialog:visible, #drupal-off-canvas-wrapper:visible, dialog[open]').last();
  try {
    await dialog.waitFor({ state: 'visible', timeout });
  } catch (error) {
    if (!isTimeout(error)) throw error;
    return null;
  }
  await ajaxSettled(page, timeout);
  return dialog;
}

/** The newest submission of a form, by its number (sid), as its results list shows it; 0 when it has none. */
async function latestSid(world, page, id) {
  await gotoUrl(page, joinUrl(world.launchUrl, `${ADMIN}/manage/${id}/results/submissions?order=sid&sort=desc`));
  const sids = await page.locator(`a[href*="/admin/structure/webform/manage/${id}/submission/"]`).evaluateAll((links) => links
    .map((a) => (a.getAttribute('href').match(/\/submission\/(\d+)/) || [])[1])
    .filter(Boolean).map(Number)).catch(() => []);
  return sids.length ? Math.max(...sids) : 0;
}

/**
 * A page of its own, logged in as the account that removes what a scenario
 * made (worldParameters.forms.cleanupUser, "admin" by default), in a browser
 * context apart from the scenario's, so the scenario's session is never
 * touched. Made once per scenario.
 */
async function cleanupPage(world) {
  if (world.formsCleanupPage) return world.formsCleanupPage;
  const handle = (world.parameters && world.parameters.forms && world.parameters.forms.cleanupUser) || 'admin';
  const user = resolveUser(world, handle);
  const browser = world.context.browser();
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  await gotoUrl(page, joinUrl(world.launchUrl, '/user/login'));
  await fillLocator(page, page.locator('#edit-name').first(), user.username, 'Username');
  await fillLocator(page, page.locator('#edit-pass').first(), user.password, 'Password');
  await Promise.all([
    // The session is checked next, with its own message.
    page.waitForURL((url) => !/\/user\/login/.test(url.pathname), { timeout: wait(world), waitUntil: 'domcontentloaded' }).catch(letTimeoutGo),
    clickLocator(page, page.locator('form#user-login-form [data-drupal-selector="edit-submit"], form#user-login-form #edit-submit, #edit-submit').first(), 'Log in', { world }),
  ]);
  if (!(await page.evaluate(() => document.body.classList.contains('user-logged-in')).catch(() => false))) {
    await context.close();
    throw friendly({
      message: `The account "${handle}" that removes what a scenario made could not log in.`,
      hint: 'worldParameters.forms.cleanupUser names a handle of the users registry with an account that administers the forms and their results.',
    });
  }
  world.formsCleanupPage = page;
  return page;
}

/**
 * Remember the newest submission of a form before the scenario first sends
 * it, so the cleanup removes only what the scenario sent.
 */
async function rememberSubmissions(world, id) {
  if (world.formsSent.has(id)) return;
  const page = await cleanupPage(world);
  world.formsSent.set(id, await latestSid(world, page, id));
}

/**
 * Press the confirm button of a confirmation form (with its "Yes, I want to …" box when it has one). The page is
 * loaded already: the box is there or not at all.
 */
async function confirmOnPage(page, world) {
  const box = page.locator('form input[type="checkbox"][name="confirm"]').first();
  if (await box.count()) await setChecked(box, true, { timeout: wait(world, 'lookup') });
  const button = page.locator('form [data-drupal-selector="edit-submit"], form #edit-submit').first();
  await Promise.all([
    page.waitForLoadState('domcontentloaded', { timeout: wait(world) }),
    clickLocator(page, button, 'Delete', { world }),
  ]);
}

/** Remove what the scenario made: the submissions it sent, then the forms it made. Returns what could not be removed. */
async function removeMade(world) {
  const failed = [];
  let page;
  try {
    page = await cleanupPage(world);
  } catch (error) {
    return [...world.formsSent.keys()].map((id) => `the submissions of ${id}`).concat(world.formsMade);
  }
  for (const [id, before] of world.formsSent) {
    if (world.formsMade.includes(id)) continue;
    try {
      for (let round = 0; round < 20; round += 1) {
        const newest = await latestSid(world, page, id);
        if (newest <= before) break;
        await gotoUrl(page, joinUrl(world.launchUrl, `${ADMIN}/manage/${id}/submission/${newest}/delete`));
        await confirmOnPage(page, world);
      }
    } catch (error) {
      failed.push(`the submissions of ${id} (${clean(error.message).slice(0, 120)})`);
    }
  }
  for (const id of world.formsMade) {
    try {
      await gotoUrl(page, joinUrl(world.launchUrl, `${ADMIN}/manage/${id}/delete`));
      // The status of the cleanup page's own document (it is not the scenario's page).
      const response = await getLastResponse({ page });
      if (response && response.status === 404) continue;
      await confirmOnPage(page, world);
    } catch (error) {
      failed.push(`the form ${id} (${clean(error.message).slice(0, 120)})`);
    }
  }
  world.formsCleanupPage = null;
  await page.context().close();
  return failed;
}

module.exports = {
  ADMIN,
  FORM_PAGES,
  escapeRegExp,
  clean,
  machineName,
  formPath,
  formId,
  formPageUrl,
  ajaxSettled,
  openDialog,
  latestSid,
  cleanupPage,
  rememberSubmissions,
  confirmOnPage,
  removeMade,
  WAIT_TIMEOUT,
  wait,
  slowWait,
  letTimeoutGo,
  OWN_LENGTH,
  withinTimeLimit,
  budget,
  navigate,
  // Deprecated: the Drupal Core pack's; the steps click with webship-js's clickLocator.
  robustClick,
  clickLocator,
  setChecked,
  isTimeout,
  pollPage,
  gotoUrl,
  getLastResponse,
  waitForPageLoad,
  friendly,
};
