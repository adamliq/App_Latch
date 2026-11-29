import React from 'react';
import Heading from '@splunk/react-ui/Heading';
import P from '@splunk/react-ui/Paragraph';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Message from '@splunk/react-ui/Message';
import styled from 'styled-components';
import * as splunkConfig from '@splunk/splunk-utils/config';
import { variables } from '@splunk/themes';

import { renderDefinitionRows } from '../components/DefinitionRows';
import { APP_DISPLAY_NAME, APP_VERSION, APP_VENDOR, APP_DESCRIPTION } from '../appInfo';

const List = styled.ul`
    margin: ${variables.spacingSmall} 0 0;
    padding-inline-start: 1.5em;
`;

function AboutPage(): React.JSX.Element {
    return (
        <div>
            <Heading level={2}>About {APP_DISPLAY_NAME}</Heading>
            <P>{APP_DESCRIPTION}</P>

            <Heading level={3}>Version</Heading>
            <DefinitionList layout="auto" termWidth="220px">
                {renderDefinitionRows([
                    ['App version', APP_VERSION],
                    ['Vendor', APP_VENDOR],
                    ['Splunk version', splunkConfig.versionLabel || 'Unavailable'],
                    ['Splunk build', String(splunkConfig.buildNumber ?? 'Unavailable')],
                ])}
            </DefinitionList>

            <Heading level={3}>Data source</Heading>
            <P>
                All content in this app — the taxonomy, catalogues, patterns, health checks, reference
                articles and calculator models — is bundled with the app as static reference data,
                extracted from the upstream LATCH tool. Calculators run entirely in your browser: no
                external network calls, credentials, or Splunk indexes are required. The S3 &amp;
                Federated Search cost calculator remembers its inputs and saved scenarios in this
                browser&apos;s local storage only.
            </P>

            <Heading level={3}>Known limitations in this release</Heading>
            <Message type="info">
                <P>
                    Every page of the upstream tool is available. These interactive extras are not yet
                    ported:
                </P>
                <List>
                    <li>the onboarding flow&apos;s interactive journey map and browser-local progress tracker;</li>
                    <li>the component ports matrix&apos;s custom-port overrides, TLS overlay, cell dialog and firewall-rule export;</li>
                    <li>the HTML and Markdown report exports of the viability assessment and logging pattern advisor;</li>
                    <li>the editable per-tenant coverage trackers on the input coverage page;</li>
                    <li>the taxonomy sunburst charts and the search across all pages.</li>
                </List>
            </Message>

            <Heading level={3}>Support and feedback</Heading>
            <P>
                See the SUPPORT.md and TROUBLESHOOTING.md files packaged with this app for how to
                get help, and SECURITY.md for how to report a security or accessibility issue.
            </P>
        </div>
    );
}

export default AboutPage;
