import React from 'react';
import styled from 'styled-components';
import Heading from '@splunk/react-ui/Heading';
import P from '@splunk/react-ui/Paragraph';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import * as splunkConfig from '@splunk/splunk-utils/config';
import { variables } from '@splunk/themes';

import { renderDefinitionRows } from '../components/DefinitionRows';
import brand from '../data/generated/brand.json';
import { APP_DISPLAY_NAME, APP_VERSION, APP_VENDOR, APP_DESCRIPTION } from '../appInfo';

/** Sets each section apart: SUIT's headings and paragraphs carry no space of their own here. */
const Page = styled.div`
    max-width: 90ch;

    && h2 {
        margin-bottom: ${variables.spacingSmall};
    }
    && h3 {
        margin: ${variables.spacingXLarge} 0 ${variables.spacingSmall};
    }
    && p {
        margin: 0 0 ${variables.spacingSmall};
    }
`;

function AboutPage(): React.JSX.Element {
    return (
        <Page>
            <Heading level={2}>About {APP_DISPLAY_NAME}</Heading>
            <P>{APP_DESCRIPTION}</P>

            <Heading level={3}>Version</Heading>
            <DefinitionList layout="auto" termWidth="220px">
                {renderDefinitionRows([
                    ['App version', APP_VERSION],
                    ['Content release', `${brand.wordmark} ${brand.release}`],
                    ['Vendor', APP_VENDOR],
                    ['Splunk version', splunkConfig.versionLabel || 'Unavailable'],
                    ['Splunk build', String(splunkConfig.buildNumber ?? 'Unavailable')],
                ])}
            </DefinitionList>

            <Heading level={3}>Data source</Heading>
            <P>
                All content in this app — the taxonomy, catalogues, patterns, health checks, reference
                articles and calculator models — is bundled with the app as static reference data,
                extracted from the LATCH web page at the content release shown above. Calculators and
                tools run entirely in your browser: no external network calls, credentials, or Splunk
                indexes are required.
            </P>
            <P>
                Work you enter is kept in this browser&apos;s local storage only, never sent to Splunk or
                anywhere else: the S3 &amp; Federated Search cost calculator&apos;s inputs and saved
                scenarios, the logging pattern advisor&apos;s implementation checklists, the component ports
                matrix&apos;s custom ports, the input coverage trackers and the onboarding journey tracker.
                Each tool&apos;s export downloads a file you choose to keep.
            </P>

            <Heading level={3}>Coverage of the upstream tool</Heading>
            <P>
                Every page and interactive tool of the upstream tool is available, including search
                across all pages, the onboarding journey map and tracker, the component ports matrix
                tools, the advisor&apos;s report exports, the input coverage trackers and the taxonomy
                sunbursts. See the release notes packaged with this app for the details.
            </P>

            <Heading level={3}>Support and feedback</Heading>
            <P>
                See the SUPPORT.md and TROUBLESHOOTING.md files packaged with this app for how to
                get help, and SECURITY.md for how to report a security or accessibility issue.
            </P>
        </Page>
    );
}

export default AboutPage;
