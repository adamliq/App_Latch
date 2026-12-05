import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import Heading from '@splunk/react-ui/Heading';
import { mixins, variables } from '@splunk/themes';

import logo from '../assets/latch-logo.png';
import RichContent from '../components/RichContent';
import brand from '../data/generated/brand.json';
import { taxonomyNodes } from '../services/taxonomyService';
import { sourceCatalogue } from '../services/sourceCatalogueService';
import { loggingPatterns } from '../services/loggingPatternService';
import { healthCheckRows } from '../services/healthCheckService';
import { APP_VERSION } from '../appInfo';
import StaticContentPage from './StaticContentPage';
import { brandAccentText, heroBackground, mutedText } from '../theme';
import type { StaticPageContent } from '../types/richContent';

const Hero = styled.div`
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: ${variables.spacingXLarge};
    align-items: center;
    margin-bottom: ${variables.spacingLarge};
    padding: clamp(20px, 3vw, 32px);
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    background: ${heroBackground};

    p {
        max-width: 80ch;
    }
    p:last-child {
        margin-bottom: 0;
    }

    @media (max-width: 900px) {
        grid-template-columns: minmax(0, 1fr);
    }
`;

const Kicker = styled.div`
    ${mixins.typography('smallBody', { weight: 'bold' })};
    margin-bottom: ${variables.spacingSmall};
    color: ${brandAccentText};
    letter-spacing: 0.12em;
    text-transform: uppercase;
`;

/** The page's level-2 heading, at the size of the web page's headline. */
const Headline = styled(Heading)`
    margin: 0 0 ${variables.spacingMedium};
    font-size: clamp(24px, 3vw, 40px);
    line-height: 1.1;
    letter-spacing: -0.02em;
`;

/** The LATCH logo, as the web page shows it; decorative once the layout stacks, so it is dropped there. */
const LogoMark = styled.div`
    width: clamp(104px, 12vw, 170px);
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: 18%;
    box-shadow: 0 18px 40px rgba(15, 32, 52, 0.18);

    img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }

    @media (max-width: 900px) {
        display: none;
    }
`;

/** The web page's hero: its eyebrow, headline, introduction and release line, with the LATCH logo. */
function HomeHero({ page, slots }: { page: StaticPageContent; slots: Record<string, React.ReactNode> }): React.JSX.Element {
    return (
        <Hero>
            <div>
                {page.eyebrow ? <Kicker>{page.eyebrow}</Kicker> : null}
                <Headline level={2}>{page.title}</Headline>
                <RichContent nodes={page.summary} slots={slots} />
            </div>
            <LogoMark>
                <img src={logo} alt={brand.logoAlt} />
            </LogoMark>
        </Hero>
    );
}

const Glance = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: ${variables.spacingMedium};
    margin-bottom: ${variables.spacingLarge};
`;

const Tile = styled(Link)`
    display: block;
    box-sizing: border-box;
    height: 100%;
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
    /* As on the web page: a chevron marks the tile as a link. */
    span::after {
        content: ' ›';
        color: ${variables.contentColorLink};
        font-weight: ${variables.fontWeightBold};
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

interface JourneyCounts {
    steps: number;
    stages: number;
    gates: number;
}

/** "LATCH at a glance": counts of what the app holds, each linking to its page. */
function AtAGlance(): React.JSX.Element {
    const [articles, setArticles] = useState(0);
    const [journey, setJourney] = useState<JourneyCounts | null>(null);
    useEffect(() => {
        let active = true;
        // The article index and the journey are large; they load on their own rather than with the home page.
        import('../data/generated/content/articles-index.json').then((index) => {
            if (active) setArticles(index.default.length);
        });
        import('../data/generated/onboarding-journey.json').then((data) => {
            const { items } = data.default.routes.onboarding;
            if (active) {
                setJourney({
                    steps: items.length,
                    stages: items.filter((item) => item.type === 'stage').length,
                    gates: items.filter((item) => item.type === 'gate').length,
                });
            }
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
        [journey?.steps ?? 0, journey ? `onboarding steps (${journey.stages} stages, ${journey.gates} gates)` : 'onboarding steps', '/onboarding-flow'],
    ];
    return (
        <Glance role="list" aria-label={`${brand.wordmark} at a glance`}>
            {tiles
                .filter(([count]) => count > 0)
                .map(([count, label, to]) => (
                    <div role="listitem" key={to}>
                        <Tile to={to}>
                            <b>{count.toLocaleString()}</b>
                            <span>{label}</span>
                        </Tile>
                    </div>
                ))}
        </Glance>
    );
}

/**
 * Home: the web page's own hero (with the LATCH logo), at-a-glance counts,
 * coverage cards, "Start here" path and quick actions. The release line
 * gives this app's version and the web page release its content comes from.
 */
function HomePage(): React.JSX.Element {
    const slots = {
        infoVersion: `${APP_VERSION} (${brand.wordmark} ${brand.release})`,
        infoGlance: <AtAGlance />,
    };
    return <StaticContentPage pageKey="info" slots={slots} renderHeader={(page) => <HomeHero page={page} slots={slots} />} />;
}

export default HomePage;
