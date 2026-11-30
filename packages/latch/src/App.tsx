import React, { Suspense, useEffect, useRef } from 'react';
import { HashRouter, Routes, Route, useLocation, useSearchParams } from 'react-router-dom';
import styled, { createGlobalStyle } from 'styled-components';
import Heading from '@splunk/react-ui/Heading';
import { variables } from '@splunk/themes';

import AppNav from './components/AppNav';
import GlobalSearch from './components/GlobalSearch';
import ErrorBoundary from './components/ErrorBoundary';
import PageLoadingFallback from './components/PageLoadingFallback';
import NotFoundPage from './pages/NotFoundPage';
import { appRoutes } from './routes';
import { APP_DISPLAY_NAME } from './appInfo';
import { mutedText, panelDescriptionText } from './theme';

// @splunk/react-page's "fixed" layout gives the app a viewport-height,
// position: relative container with overflow hidden, so the app must scroll
// its own regions (the sidebar and the main content scroll independently).
// react-page renders into an unstyled wrapper div inside that container, so
// `height: 100%` would resolve against an auto height; pinning the shell to
// the positioned container is what actually bounds it to the viewport.
const AppShell = styled.div`
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
`;

const AppHeader = styled.header`
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: ${variables.spacingSmall} ${variables.spacingLarge};
    padding: ${variables.spacingSmall} ${variables.spacingLarge};
    border-bottom: 1px solid ${variables.borderColor};
    background: ${variables.backgroundColorPage};
`;

const AppBody = styled.div`
    flex: 1 1 auto;
    display: flex;
    min-height: 0;

    @media (max-width: 900px) {
        flex-direction: column;
        overflow-y: auto;
    }
`;

const Sidebar = styled.div`
    flex: 0 0 260px;
    overflow-y: auto;
    padding: ${variables.spacingMedium} ${variables.spacingSmall};
    border-right: 1px solid ${variables.borderColor};
    background: ${variables.backgroundColorSidebar};

    @media (max-width: 900px) {
        flex: 0 0 auto;
        border-right: 0;
        border-bottom: 1px solid ${variables.borderColor};
        overflow-y: visible;
    }
`;

const AppMain = styled.main`
    flex: 1 1 auto;
    min-width: 0;
    overflow-y: auto;
    padding: ${variables.spacingLarge};
    background: ${variables.backgroundColorPage};

    /* Focusable so keyboard users can scroll it (it is the page's scroll
       container); the ring shows only for keyboard focus. */
    &:focus {
        outline: none;
    }
    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: -2px;
    }

    @media (max-width: 900px) {
        overflow-y: visible;
    }
`;

const SkipLink = styled.a`
    position: absolute;
    left: -9999px;
    top: auto;
    z-index: ${variables.zindexPopover};

    &:focus {
        left: ${variables.spacingMedium};
        top: ${variables.spacingMedium};
        padding: ${variables.spacingSmall} ${variables.spacingMedium};
        background: ${variables.backgroundColorPage};
        border: 1px solid ${variables.borderColorStrong};
    }
`;

/**
 * On navigation to a different page: reset the main region's scroll and move
 * focus to it, so keyboard and screen-reader users start at the new page's
 * content rather than wherever the previous page left them. Deep links to a
 * section (?section=...) are handled by the page itself.
 */
function MainRegion({ children }: { children: React.ReactNode }): React.JSX.Element {
    const location = useLocation();
    const mainRef = useRef<HTMLElement>(null);
    const previousPath = useRef(location.pathname);

    useEffect(() => {
        if (previousPath.current === location.pathname) return;
        previousPath.current = location.pathname;
        const main = mainRef.current;
        if (!main) return;
        main.scrollTop = 0;
        if (!new URLSearchParams(location.search).get('section')) {
            main.focus({ preventScroll: true });
        }
    }, [location.pathname, location.search]);

    return (
        <AppMain id="main-content" tabIndex={0} ref={mainRef}>
            {/* Keyed by page so an error in one page doesn't persist after navigating away. */}
            <ErrorBoundary key={location.pathname}>{children}</ErrorBoundary>
        </AppMain>
    );
}

/**
 * The hash router owns the URL fragment, so a plain "#main-content" link
 * would be treated as a route; this moves focus to the main region instead.
 */
function focusMainContent(event: React.MouseEvent<HTMLAnchorElement>): void {
    event.preventDefault();
    const main = document.getElementById('main-content');
    main?.focus();
}

/**
 * SUIT colours definition-list terms with its muted colour, which falls below
 * AA contrast in the enterprise light theme; this applies the accessible one
 * everywhere, including dialogs (rendered outside the app's own tree).
 */
const AccessibleTerms = createGlobalStyle`
    dt[data-test='term'] {
        color: ${mutedText};
    }
    [data-test='collapsible-panel'] [data-test='description'] {
        color: ${panelDescriptionText};
    }
`;

/** Query parameters a search result (or other link) uses to pre-set a page: its search, selection or highlight. */
const LINK_PARAMS = ['q', 'item', 'highlight'];

/**
 * Starts the page afresh when a link changes what it should show, so a page
 * already open still takes up a new search or selection; pages read these
 * parameters only when they mount.
 */
function LinkedPage({ children }: { children: React.ReactNode }): React.JSX.Element {
    const [searchParams] = useSearchParams();
    const key = LINK_PARAMS.map((name) => searchParams.get(name) ?? '').join('\u0000');
    return <React.Fragment key={key}>{children}</React.Fragment>;
}

function App(): React.JSX.Element {
    return (
        <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <AccessibleTerms />
            <AppShell>
                <SkipLink href="#main-content" onClick={focusMainContent}>
                    Skip to main content
                </SkipLink>
                <AppHeader>
                    <Heading level={1}>{APP_DISPLAY_NAME}</Heading>
                    <GlobalSearch />
                </AppHeader>
                <AppBody>
                    <Sidebar>
                        <AppNav />
                    </Sidebar>
                    <MainRegion>
                        <Suspense fallback={<PageLoadingFallback />}>
                            <Routes>
                                {appRoutes.flatMap(({ key, path, element: Element, childPaths = [] }) =>
                                    [path, ...childPaths].map((pattern) => (
                                        <Route
                                            key={`${key}:${pattern}`}
                                            path={pattern}
                                            element={
                                                <LinkedPage>
                                                    <Element />
                                                </LinkedPage>
                                            }
                                        />
                                    ))
                                )}
                                <Route path="*" element={<NotFoundPage />} />
                            </Routes>
                        </Suspense>
                    </MainRegion>
                </AppBody>
            </AppShell>
        </HashRouter>
    );
}

export default App;
