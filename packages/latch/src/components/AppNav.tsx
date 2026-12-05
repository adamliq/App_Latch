import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { mixins, variables } from '@splunk/themes';

import { appRoutes, leadingRouteKeys, navGroups, routeForPath } from '../routes';
import type { AppRoute, NavGroupId } from '../routes';

const NavList = styled.ul`
    list-style: none;
    margin: 0;
    padding: 0;
`;

const NavLink = styled.a`
    ${mixins.typography('body')};
    display: block;
    padding: ${variables.spacingXSmall} ${variables.spacingSmall};
    border-inline-start: 3px solid transparent;
    color: ${variables.contentColorDefault};
    text-decoration: none;
    border-radius: 0 ${variables.borderRadius} ${variables.borderRadius} 0;

    &:hover {
        background: ${variables.backgroundColorHover};
        color: ${variables.contentColorActive};
    }

    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: -2px;
    }

    &[aria-current='page'] {
        border-inline-start-color: ${variables.interactiveColorPrimary};
        background: ${variables.interactiveColorOverlaySelected};
        color: ${variables.contentColorActive};
        font-weight: ${variables.fontWeightSemiBold};
    }
`;

const GroupPanels = styled.div`
    margin: ${variables.spacingSmall} 0;

    > * + * {
        margin-top: ${variables.spacingXSmall};
    }
`;

function isPlainLeftClick(event: React.MouseEvent): boolean {
    return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

interface NavItemsProps {
    routes: AppRoute[];
    activeKey: string | undefined;
}

function NavItems({ routes, activeKey }: NavItemsProps): React.JSX.Element {
    const navigate = useNavigate();
    return (
        <NavList>
            {routes.map((item) => (
                <li key={item.key}>
                    <NavLink
                        href={`#${item.path}`}
                        aria-current={item.key === activeKey ? 'page' : undefined}
                        onClick={(event) => {
                            if (!isPlainLeftClick(event)) return;
                            event.preventDefault();
                            navigate(item.path);
                        }}
                    >
                        {item.label}
                    </NavLink>
                </li>
            ))}
        </NavList>
    );
}

/**
 * Primary in-app navigation: a single navigation landmark with the app's
 * pages grouped as in the upstream tool's main menu. Groups are SUIT
 * CollapsiblePanels (accessible disclosure buttons); the group containing
 * the current page is always expanded. Links keep real hash-router hrefs so
 * open-in-new-tab and copy-link work, but plain clicks navigate in-app.
 */
function AppNav(): React.JSX.Element {
    const location = useLocation();
    const activeRoute = routeForPath(location.pathname);
    const activeGroup = activeRoute?.group ?? null;
    const [openGroups, setOpenGroups] = useState<Set<NavGroupId>>(
        () => new Set(activeGroup ? [activeGroup] : [])
    );

    useEffect(() => {
        if (activeGroup) {
            setOpenGroups((current) => (current.has(activeGroup) ? current : new Set([...current, activeGroup])));
        }
    }, [activeGroup]);

    const leading = appRoutes.filter((r) => r.group === null && leadingRouteKeys.includes(r.key));
    const trailing = appRoutes.filter((r) => r.group === null && !leadingRouteKeys.includes(r.key));

    return (
        <nav aria-label="Main menu">
            <NavItems routes={leading} activeKey={activeRoute?.key} />
            <GroupPanels>
                {navGroups.map((group) => {
                    const routes = appRoutes.filter((r) => r.group === group.id);
                    if (routes.length === 0) return null;
                    return (
                        <CollapsiblePanel
                            key={group.id}
                            panelId={group.id}
                            title={group.label}
                            appearance="subtle"
                            inset={false}
                            overflow="visible"
                            open={openGroups.has(group.id)}
                            onChange={(_event, { action }) => {
                                setOpenGroups((current) => {
                                    const next = new Set(current);
                                    if (action === 'open') next.add(group.id);
                                    else next.delete(group.id);
                                    return next;
                                });
                            }}
                        >
                            <NavItems routes={routes} activeKey={activeRoute?.key} />
                        </CollapsiblePanel>
                    );
                })}
            </GroupPanels>
            <NavItems routes={trailing} activeKey={activeRoute?.key} />
        </nav>
    );
}

export default AppNav;
