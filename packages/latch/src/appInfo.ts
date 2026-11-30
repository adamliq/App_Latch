/**
 * Single source of truth for identity/version strings shown in the UI.
 * Keep in sync with splunk-app/latch/default/app.conf and app.manifest —
 * scripts/validate-release.js checks that these stay consistent.
 */
export const APP_DISPLAY_NAME = 'Latch';
export const APP_FOLDER_NAME = 'latch';
export const APP_VERSION = '1.3.0';
export const APP_VENDOR = 'adamliq';
export const APP_DESCRIPTION =
    'Assess, design and assure SIEM data source onboarding: the LATCH taxonomy, onboarding calculators, logging patterns, health checks and Splunk reference material.';
