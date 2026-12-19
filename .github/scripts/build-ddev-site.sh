#!/usr/bin/env bash
# Builds the site the suite runs against: Drupal (the recommended project, ~11.5.0 by default) with the Webform module
# from drupal.org, in a DDEV project, the way a new site starts:
#   - the Standard profile, the Webform module and its UI (the free, open-source module: no add-on that needs an
#     account anywhere), its first-run notices left as they are;
#   - the test forms of the pack (site/forms/*.yml, the pack's own, created by site/import.php): "Event registration"
#     (required fields, a condition, an email handler, a confirmation message), "Feedback" (two pages and a
#     preview, a confirmation page) next to the "Contact" form the module installs;
#   - the accounts of the suite; mail goes to the project's mail catcher (Mailpit, port 8026 of the site).
#
# Settings (environment variables, all optional):
#   PROJECT_NAME        the DDEV project name                                  (default webformsteps)
#   SITE_DIR            the project folder                                     (default a new temporary folder)
#   DRUPAL_VERSION      the Drupal core line: 11.5, 11.4, 11 or a constraint   (default 11.5)
#   WEBFORM_VERSION     the Webform release, a Composer constraint             (default ^6.3)
#   PHP_VERSION         the PHP of the web container                           (default 8.4)
#   SITE_TITLE          the name of the site                                   (default Webship Site)
#   MEMORY_LIMIT        a memory cap for the web and the database containers, e.g. 1g (default none)
#   START_LOCK          a lock file: `ddev start` runs under `flock -x` on it (a shared machine's router)
#   COUNTS_ONLY         1: build nothing; print what the site in SITE_DIR holds (the accounts and their roles, the
#                       forms with a hash of their elements, handlers and settings, the submissions of each form),
#                       so a run that must leave the site as it found it can be checked with a diff
#   RESET_ONLY          1: build nothing; put the site in SITE_DIR back as the build left it, after a run that was
#                       stopped half way (the suite's forms and every submission go, the test forms come back)
#
# The accounts are configuration: this script creates them and cucumber.js names them; the features never create or
# delete an account. Each is named after its role, with one password:
#   administrator  dD.123123ddd  Administrator (the installer's account)
#   editor         dD.123123ddd  Content editor, who may also build forms and read the results of every form
#   authenticated  dD.123123ddd  no role: may send a form, never read its results
set -euo pipefail
# No command of the build reads a terminal: a container command waits forever on an open stdin pipe.
exec < /dev/null

PROJECT_NAME="${PROJECT_NAME:-webformsteps}"
DRUPAL_VERSION="${DRUPAL_VERSION:-11.5}"
WEBFORM_VERSION="${WEBFORM_VERSION:-^6.3}"
PHP_VERSION="${PHP_VERSION:-8.4}"
SITE_TITLE="${SITE_TITLE:-Webship Site}"
PASSWORD='dD.123123ddd'
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"

mkdir -p "$SITE_DIR"
cd "$SITE_DIR"

# The test forms: each YAML file of site/forms is one form, created (or put back) by site/import.php.
import_forms() {
  mkdir -p webship-test
  cp "$REPO_DIR"/site/import.php "$REPO_DIR"/site/forms/*.yml webship-test/
  if [ "${RESET:-}" = "1" ]; then touch webship-test/RESET; fi
  ddev drush php:script webship-test/import.php
  rm -rf webship-test
}

if [ "${COUNTS_ONLY:-}" = "1" ]; then
  mkdir -p webship-test
  cp "$REPO_DIR"/site/counts.php webship-test/
  ddev drush php:script webship-test/counts.php
  rm -rf webship-test
  exit 0
fi

if [ "${RESET_ONLY:-}" = "1" ]; then
  RESET=1 import_forms
  echo "The site is back as the build left it."
  exit 0
fi

start() {
  if [ -n "${START_LOCK:-}" ]; then flock -x "$START_LOCK" ddev start -y; else ddev start -y; fi
}

case "$DRUPAL_VERSION" in
  11|12) TEMPLATE="drupal/recommended-project:^$DRUPAL_VERSION" ;;
  [0-9]*.[0-9]*) TEMPLATE="drupal/recommended-project:~$DRUPAL_VERSION.0" ;;
  *) TEMPLATE="drupal/recommended-project:$DRUPAL_VERSION" ;;
esac
PROJECT_TYPE="drupal${DRUPAL_VERSION%%.*}"

# Node.js 24, the line the workspace builds run.
ddev config --project-type="$PROJECT_TYPE" --docroot=web --project-name="$PROJECT_NAME" --php-version="$PHP_VERSION" --nodejs-version=24
if [ -n "${MEMORY_LIMIT:-}" ]; then
  printf 'services:\n  web:\n    mem_limit: %s\n  db:\n    mem_limit: %s\n' "$MEMORY_LIMIT" "$MEMORY_LIMIT" > .ddev/docker-compose.memory.yaml
fi
start
SITE_URL="$(ddev describe -j | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['primary_url'])")"

if [ ! -f composer.json ]; then
  ddev composer create-project "$TEMPLATE" --no-interaction
fi
ddev composer require drush/drush "drupal/webform:$WEBFORM_VERSION" --no-interaction
ddev drush site:install standard --yes --site-name="$SITE_TITLE" \
  --account-name=administrator --account-pass="$PASSWORD" --account-mail=administrator@example.com
ddev drush config:set system.site mail administrator@example.com --yes
ddev drush pm:install webform webform_ui --yes

# The accounts of the suite (the installer's account is the administrator). The editor may build forms and read the
# results of every form; an account with no role may send a form, never read its results.
ddev drush user:create editor --mail=editor@example.com --password="$PASSWORD"
ddev drush user:role:add content_editor editor
ddev drush role:perm:add content_editor 'access webform overview,create webform,edit own webform,delete own webform,view any webform submission,edit any webform submission,delete any webform submission'
ddev drush user:create authenticated --mail=authenticated@example.com --password="$PASSWORD"

import_forms
ddev drush cache:rebuild

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
echo "Built the site at $SITE_URL: Drupal $(ddev drush status --field=drupal-version), Webform $(ddev drush pm:list --filter=webform --field=version --status=enabled | head -1), PHP $PHP_VERSION"
