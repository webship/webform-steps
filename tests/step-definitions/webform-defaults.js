'use strict';

// What this pack brings along for every scenario. Not a step file.
//
//   1. The Drupal Core pack's steps. A project installs this pack alone: the
//      login by a handle of the users registry, the messages, the named pages,
//      the listings and the access checks of the site come from
//      @webship-js/drupal-core-steps, which this package depends on and loads
//      here, so one `require` glob in cucumber.js is enough.
//
//   2. The mail catcher's steps. The email handlers of a form send mail; the
//      steps that read it (an email to an address should arrive, its subject,
//      its body, its links) come from @webship-js/mailpit-steps, loaded here
//      the same way.
//
//      A project that lists either pack's glob as well is fine while npm
//      installed one copy of it (Node loads a file once); a second, nested copy
//      (the project pins another release line of it) registers its steps
//      twice, so drop that glob then (see README).
//
//   3. After each scenario: the forms it made in the form builder and the
//      submissions it sent are removed again, as the account the cleanup uses
//      (worldParameters.forms.cleanupUser, "admin" by default), so a run leaves
//      the site as it found it. Only what the scenario made: a submission that
//      was there before it started is never touched.

const fs = require('fs');
const path = require('path');
const { Before, After } = require('@cucumber/cucumber');

/** The step files of an installed pack, loaded in a stable order. */
function loadPack(name) {
  const dir = path.join(path.dirname(require.resolve(`${name}/package.json`)), 'tests', 'step-definitions');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
    require(path.join(dir, file));
  }
  return dir;
}

const CORE_STEPS_DIR = loadPack('@webship-js/drupal-core-steps');
const MAIL_STEPS_DIR = loadPack('@webship-js/mailpit-steps');

const {
  removeMade, slowWait, OWN_LENGTH, withinTimeLimit,
} = require('./webform-helpers');

Before(function () {
  // The forms the scenario made, by machine name, and the newest submission of
  // each form it sent, as it was before the first send.
  this.formsMade = [];
  this.formsSent = new Map();
});

// The cleanup may take longer than one step (several pages per submission): it runs with OWN_LENGTH, bounded by
// worldParameters.forms.slowWait. A cleanup that runs out of time is reported like one that failed.
After(OWN_LENGTH, async function () {
  if (!this.formsMade.length && !this.formsSent.size) return;
  let failed;
  try {
    failed = await withinTimeLimit(slowWait(this), 'The removal of what the scenario made', () => removeMade(this));
  } catch (error) {
    failed = [String(error && error.message).split('\n')[0]];
  }
  if (failed.length) {
    console.warn(`[webform-steps] Could not remove what the scenario made: ${failed.join(', ')}. The build script's RESET_ONLY=1 puts the test site back.`);
  }
});

module.exports = { CORE_STEPS_DIR, MAIL_STEPS_DIR };
