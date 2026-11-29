import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { mixins, variables } from '@splunk/themes';

import { taxonomyNodes } from '../services/taxonomyService';
import { sourceCatalogue } from '../services/sourceCatalogueService';
import { loggingPatterns } from '../services/loggingPatternService';
import { healthCheckRows } from '../services/healthCheckService';
import { APP_VERSION } from '../appInfo';
import StaticContentPage from './StaticContentPage';
import { mutedText } from '../theme';

const Glance = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: ${variables.spacingMedium};
    margin-bottom: ${variables.spacingLarge};
`;

const Tile = styled(Link)`
    display: block;
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    color: inherit;
    text-decoration: none;

    b {
        display: block;
        ${mixins.typography('title3')};
    }
    span {
        ${mixins.typography('body')};
        color: ${mutedText};
    }
    &:hover {
        border-color: ${variables.borderColorStrong};
        background: ${variables.backgroundColorHover};
    }
    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 2px;
    }
`;

/** "LATCH at a glance": counts of what the app holds, each linking to its page. */
function AtAGlance(): React.JSX.Element {
    const [articles, setArticles] = useState(0);
    useEffect(() => {
        let active = true;
        // The article index is large; it loads on its own rather than with the home page.
        import('../data/generated/content/articles-index.json').then((index) => {
            if (active) setArticles(index.default.length);
        });
        return () => {
            active = false;
        };
    }, []);
    const tiles: Array<[number, string, string]> = [
        [taxonomyNodes.filter((n) => n.nodeType === 'taxonomy').length, 'taxonomy terms', '/taxonomy'],
        [healthCheckRows.length, 'health-check templates', '/health'],
        [loggingPatterns.length, 'logging patterns', '/patterns'],
        [sourceCatalogue.length, 'data sources in the catalogue', '/catalogue'],
        [articles, 'reference articles', '/reference'],
    ];
    return (
        <Glance role="list" aria-label="LATCH at a glance">
            {tiles
                .filter(([count]) => count > 0)
                .map(([count, label, to]) => (
                    <div role="listitem" key={label}>
                        <Tile to={to}>
                            <b>{count.toLocaleString()}</b>
                            <span>{label}</span>
                        </Tile>
                    </div>
                ))}
        </Glance>
    );
}

/** Home: upstream's own introduction, coverage cards, "Start here" path and quick actions. */
function HomePage(): React.JSX.Element {
    return <StaticContentPage pageKey="info" slots={{ infoVersion: APP_VERSION, infoGlance: <AtAGlance /> }} />;
}

export default HomePage;
