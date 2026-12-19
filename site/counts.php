<?php

/**
 * @file
 * Prints what the site holds, one line each, sorted (drush php:script): the
 * accounts and their roles, the forms with a hash of their elements, handlers
 * and settings, and the submissions of each form. A run of the suite must
 * leave every line as it found it.
 */

$out = [];
foreach (\Drupal::entityTypeManager()->getStorage('user')->loadMultiple() as $account) {
  if ($account->id() == 0) {
    continue;
  }
  $roles = $account->getRoles(TRUE);
  sort($roles);
  $out[] = sprintf('account %s|%s|%s', $account->getAccountName(), implode(',', $roles), $account->isActive() ? 'active' : 'blocked');
}
$submissions = \Drupal::entityTypeManager()->getStorage('webform_submission');
foreach (\Drupal::entityTypeManager()->getStorage('webform')->loadMultiple() as $webform) {
  if ($webform->isTemplate()) {
    continue;
  }
  $handlers = [];
  foreach ($webform->getHandlers() as $handler) {
    $handlers[] = $handler->getHandlerId() . ':' . md5(serialize($handler->getConfiguration()));
  }
  sort($handlers);
  $count = $submissions->getQuery()->accessCheck(FALSE)->condition('webform_id', $webform->id())->count()->execute();
  $out[] = sprintf('form %s|%s|%s|elements %s|settings %s|handlers %s|submissions %d', $webform->id(), $webform->label(), $webform->status() ? 'open' : 'closed', md5((string) $webform->getElementsRaw()), md5(serialize($webform->getSettings())), implode(',', $handlers), $count);
}
sort($out);
echo implode("\n", $out) . "\n";
