import React from 'react';
import layout from '@splunk/react-page/18';
import { getUserTheme } from '@splunk/splunk-utils/themes';

import App from './App';
import brand from './data/generated/brand.json';

/**
 * The page title is the web page's own. Splunk's app bar is hidden: this app
 * is a single view with its own navigation, and its header carries the
 * logo, name and search, as the web page's header does.
 */
const page = { pageTitle: brand.title, layout: 'fixed', hideAppBar: true };

// getUserTheme() (current) replaces the deprecated defaultTheme()/
// getThemeOptions() + manual <SplunkThemeProvider> wrapping: @splunk/react-page
// now applies the resolved theme itself via the `theme` option, matching the
// pattern @splunk/create (>= 11.0.0) scaffolds.
getUserTheme()
    .then((theme) => {
        layout(<App />, { ...page, theme });
    })
    .catch(() => {
        layout(<App />, page);
    });
