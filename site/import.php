<?php

/**
 * @file
 * Creates the test forms of the pack from the YAML files beside this script
 * (drush php:script). A form that exists already is left alone, unless a file
 * named RESET sits beside this script: then the forms the suite made (their
 * title starts with "Suite"), and every submission, are removed, and each test
 * form is made again as its file describes it.
 */

use Drupal\Component\Serialization\Yaml;
use Drupal\webform\Entity\Webform;

$dir = __DIR__;
$reset = file_exists("$dir/RESET");
$storage = \Drupal::entityTypeManager()->getStorage('webform');
$submissions = \Drupal::entityTypeManager()->getStorage('webform_submission');

if ($reset) {
  foreach ($storage->loadMultiple() as $webform) {
    if (str_starts_with($webform->label(), 'Suite')) {
      $webform->delete();
      echo "Removed the suite's form \"{$webform->label()}\".\n";
    }
  }
  $sids = $submissions->getQuery()->accessCheck(FALSE)->execute();
  foreach (array_chunk($sids, 50) as $chunk) {
    $submissions->delete($submissions->loadMultiple($chunk));
  }
  echo 'Removed ' . count($sids) . " submission(s).\n";
}

$handlers = \Drupal::service('plugin.manager.webform.handler');
foreach (glob("$dir/*.yml") as $file) {
  $data = Yaml::decode(file_get_contents($file));
  $existing = $storage->load($data['id']);
  if ($existing && !$reset) {
    echo "The form \"{$data['title']}\" is there already.\n";
    continue;
  }
  if ($existing) {
    $existing->delete();
  }
  $webform = Webform::create([
    'id' => $data['id'],
    'title' => $data['title'],
    'description' => $data['description'] ?? '',
    'elements' => $data['elements'],
    'status' => Webform::STATUS_OPEN,
  ]);
  $webform->setSettings(($data['settings'] ?? []) + Webform::getDefaultSettings());
  foreach ($data['handlers'] ?? [] as $handler_id => $handler) {
    $instance = $handlers->createInstance($handler['id'], [
      'handler_id' => $handler_id,
      'label' => $handler['label'],
      'weight' => $handler['weight'] ?? 0,
      'status' => TRUE,
    ]);
    $instance->setConfiguration(['settings' => ($handler['settings'] ?? []) + $instance->defaultConfiguration()] + $instance->getConfiguration());
    $webform->addWebformHandler($instance);
  }
  $webform->save();
  echo "Made the form \"{$data['title']}\" at /form/" . str_replace('_', '-', $data['id']) . ".\n";
}
