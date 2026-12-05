import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { variables } from '@splunk/themes';

import cornerIcon from '../assets/corner-icon.png';
import logo from '../assets/latch-logo.png';
import brand from '../data/generated/brand.json';
import { APP_VERSION } from '../appInfo';
import { BRAND_NAVY, BRAND_ON_NAVY, BRAND_ON_NAVY_MUTED, BRAND_ON_NAVY_SOFT, mutedText } from '../theme';
import GlobalSearch from './GlobalSearch';

const Bar = styled.header`
    flex: 0 0 auto;
    position: relative;
    z-index: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 14px;
    padding: 10px ${variables.spacingLarge};
    background: ${BRAND_NAVY};
    color: ${BRAND_ON_NAVY};
    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.18);
`;

const CornerIcon = styled.img`
    display: block;
    flex-shrink: 0;
    width: 32px;
    height: 32px;
    border-radius: 8px;

    @media (max-width: 900px) {
        display: none;
    }
`;

const BrandText = styled.div`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 10px;
    min-width: 0;
`;

/** The app's level-1 heading: the wordmark, inside the link home. */
const Title = styled.h1`
    margin: 0;
    font: inherit;
`;

const HomeLink = styled(Link)`
    display: flex;
    align-items: center;
    gap: 10px;
    border-radius: 9px;
    color: ${BRAND_ON_NAVY};
    text-decoration: none;

    &:hover,
    &:focus {
        color: ${BRAND_ON_NAVY};
        text-decoration: none;
    }
    /* The navy needs a white ring; the theme's focus colour is too dark on it. */
    &:focus-visible {
        outline: 2px solid ${BRAND_ON_NAVY};
        outline-offset: 3px;
    }
`;

const Logo = styled.img`
    display: block;
    flex-shrink: 0;
    width: 36px;
    height: 36px;
    border-radius: 9px;
`;

const Wordmark = styled.span`
    font-size: 19px;
    font-weight: ${variables.fontWeightBold};
    letter-spacing: 0.01em;
    line-height: 1;
`;

const Version = styled.span`
    padding: 2px 7px;
    border: 1px solid rgba(255, 255, 255, 0.28);
    border-radius: 999px;
    font-family: ${variables.monoFontFamily};
    font-size: 11px;
    font-weight: ${variables.fontWeightBold};
    letter-spacing: 0.02em;
    line-height: 1.4;
    color: ${BRAND_ON_NAVY_SOFT};
    white-space: nowrap;

    @media (max-width: 480px) {
        display: none;
    }
`;

const Tagline = styled.span`
    font-size: 11px;
    font-weight: ${variables.fontWeightBold};
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: ${BRAND_ON_NAVY_MUTED};

    @media (max-width: 1200px) {
        display: none;
    }
`;

const SearchSlot = styled.div`
    flex: 1 1 280px;
    max-width: 560px;
    margin-inline: auto;

    /* SUIT's search box is see-through; on the navy it takes the theme's own input surface, so what is typed reads. */
    [data-test='search'] {
        background: ${variables.backgroundColorSection};
    }
    input::placeholder {
        color: ${mutedText};
        opacity: 1;
    }
`;

/**
 * The app's header, as the web page's: its corner icon, the LATCH logo and
 * wordmark (the link home), the version, the tagline and search. The
 * wordmark and tagline are the page's own (scripts/extract-brand.js); the
 * version is this app's, with the web page's release it was ported from in
 * its tooltip.
 */
function BrandHeader(): React.JSX.Element {
    return (
        <Bar>
            <CornerIcon src={cornerIcon} alt="" aria-hidden="true" />
            <BrandText>
                <Title>
                    <HomeLink to="/" title={`${brand.wordmark} home`}>
                        <Logo src={logo} alt="" />
                        <Wordmark>{brand.wordmark}</Wordmark>
                    </HomeLink>
                </Title>
                <Version title={`App version ${APP_VERSION}, with content from ${brand.wordmark} ${brand.release}`}>v{APP_VERSION}</Version>
                <Tagline>{brand.tagline}</Tagline>
            </BrandText>
            <SearchSlot>
                <GlobalSearch />
            </SearchSlot>
        </Bar>
    );
}

export default BrandHeader;
