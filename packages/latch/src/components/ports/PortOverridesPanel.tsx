import React, { useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import P from '@splunk/react-ui/Paragraph';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import { PORT_OVERRIDE_DEFS, isValidPortInput, overrideIntro, overrideStatus, withPortInput } from '../../services/portsGrid';
import type { PortOverrides } from '../../services/portsGrid';
import { mutedText } from '../../theme';

const Fields = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: ${variables.spacingSmall} ${variables.spacingMedium};
    margin-bottom: ${variables.spacingMedium};
`;

const Actions = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    align-items: center;
`;

const Status = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const numericKeyboard = (input: HTMLInputElement | null) => input?.setAttribute('inputmode', 'numeric');

/**
 * Your environment's ports: listener ports moved off Splunk's defaults. The
 * matrix, flow schema table, cell details and exports then show these ports
 * for flows into customer-run Splunk components. Kept in this browser.
 */
function PortOverridesPanel({ overrides, onChange }: { overrides: PortOverrides; onChange: (next: PortOverrides) => void }): React.JSX.Element {
    // What's typed, including entries that aren't valid ports (yet).
    const [drafts, setDrafts] = useState<Record<string, string>>(() => ({ ...overrides }));
    const status = overrideStatus(overrides);
    return (
        <CollapsiblePanel title="Your environment's ports" description={status} defaultOpen={false} headingLevel={3}>
            <P>{overrideIntro}</P>
            <Fields>
                {PORT_OVERRIDE_DEFS.map((def) => {
                    const raw = drafts[def.key] ?? '';
                    const valid = isValidPortInput(raw);
                    return (
                        <ControlGroup
                            key={def.key}
                            label={def.label}
                            labelPosition="top"
                            help={`Splunk default: ${def.defaultPort}`}
                            error={valid ? false : 'Enter a port from 1 to 65535, or leave it blank for the default.'}
                        >
                            <Text
                                value={raw}
                                placeholder={def.defaultPort}
                                error={!valid}
                                inputRef={numericKeyboard}
                                onChange={(_e, data) => {
                                    setDrafts({ ...drafts, [def.key]: data.value });
                                    onChange(withPortInput(overrides, def.key, data.value));
                                }}
                            />
                        </ControlGroup>
                    );
                })}
            </Fields>
            <Actions>
                <Button
                    appearance="secondary"
                    label="Reset to Splunk defaults"
                    onClick={() => {
                        setDrafts({});
                        onChange({});
                    }}
                />
                <Status role="status">{status}</Status>
            </Actions>
        </CollapsiblePanel>
    );
}

export default PortOverridesPanel;
