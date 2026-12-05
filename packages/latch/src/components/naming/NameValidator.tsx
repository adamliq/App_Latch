import React, { useState } from 'react';
import styled from 'styled-components';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import { variables } from '@splunk/themes';

import { DEFAULT_NAME, namingPatterns, validateName } from '../../services/namingValidator';
import type { NamingResult } from '../../services/namingValidator';

const Layout = styled.div`
    display: grid;
    gap: ${variables.spacingSmall};
    max-width: 480px;

    /* The verdict sits directly under the name it is about. */
    [data-test='message'] {
        margin: 0;
    }
`;

const MESSAGE_TYPE: Record<NamingResult['state'], 'info' | 'success' | 'error'> = { empty: 'info', valid: 'success', invalid: 'error' };

/**
 * The naming convention's name validator (upstream's): choose an object
 * type, type a proposed name, and see at once whether it matches that
 * governed pattern, or what a valid name needs.
 */
function NameValidator(): React.JSX.Element {
    const [key, setKey] = useState(namingPatterns[0].key);
    const [value, setValue] = useState(DEFAULT_NAME);
    const pattern = namingPatterns.find((p) => p.key === key) ?? namingPatterns[0];
    const result = validateName(pattern, value);
    return (
        <Layout>
            <ControlGroup label="Object type" labelPosition="top">
                <Select value={key} onChange={(_event, data) => setKey(String(data.value))}>
                    {namingPatterns.map((p) => (
                        <Select.Option key={p.key} label={p.label} value={p.key} />
                    ))}
                </Select>
            </ControlGroup>
            <ControlGroup label="Proposed name" labelPosition="top">
                <Text value={value} spellCheck={false} onChange={(_event, data) => setValue(data.value)} />
            </ControlGroup>
            <div role="status" aria-live="polite">
                <Message type={MESSAGE_TYPE[result.state]} appearance="fill">
                    {result.lead ? <strong>{result.lead} </strong> : null}
                    {result.text}
                    {result.example ? (
                        <>
                            {' '}
                            <code>{result.example}</code>
                        </>
                    ) : null}
                </Message>
            </div>
        </Layout>
    );
}

export default NameValidator;
