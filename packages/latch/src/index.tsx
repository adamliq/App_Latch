import React from 'react';
import layout from '@splunk/react-page/18';
import { getUserTheme } from '@splunk/splunk-utils/themes';

import App from './App';
import { APP_DISPLAY_NAME } from './appInfo';

// getUserTheme() (current) replaces the deprecated defaultTheme()/
// getThemeOptions() + manual <SplunkThemeProvider> wrapping: @splunk/react-page
// now applies the resolved theme itself via the `theme` option, matching the
// pattern @splunk/create (>= 11.0.0) scaffolds.
getUserTheme()
    .then((theme) => {
        layout(<App />, {
            theme,
            pageTitle: `${APP_DISPLAY_NAME} — SIEM onboarding taxonomy`,
            layout: 'fixed',
        });
    })
    .catch(() => {
        layout(<App />, {
            pageTitle: `${APP_DISPLAY_NAME} — SIEM onboarding taxonomy`,
            layout: 'fixed',
        });
    });
