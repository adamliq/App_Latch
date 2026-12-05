import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import { mixins, variables } from '@splunk/themes';

import { copyText } from '../utils/clipboard';
import { mutedText } from '../theme';

const Wrapper = styled.span`
    display: inline-flex;
    align-items: center;
    gap: ${variables.spacingSmall};
`;

const Status = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

interface CopyButtonProps {
    text: string;
    label?: string;
    /** A fuller name for assistive technology, where several buttons share a label (e.g. "Copy: <command>"). */
    ariaLabel?: string;
    appearance?: 'default' | 'primary' | 'secondary' | 'subtle';
}

/** A button that copies `text`, announcing the result to screen readers. */
function CopyButton({ text, label = 'Copy', ariaLabel, appearance = 'secondary' }: CopyButtonProps): React.JSX.Element {
    const [status, setStatus] = useState('');
    const timer = useRef<ReturnType<typeof setTimeout>>();

    useEffect(() => () => clearTimeout(timer.current), []);

    return (
        <Wrapper>
            <Button
                appearance={appearance}
                label={label}
                aria-label={ariaLabel}
                onClick={async () => {
                    const ok = await copyText(text);
                    setStatus(ok ? 'Copied to clipboard' : 'Copy failed: select the text and copy it manually');
                    clearTimeout(timer.current);
                    timer.current = setTimeout(() => setStatus(''), 4000);
                }}
            />
            <Status role="status" aria-live="polite">
                {status}
            </Status>
        </Wrapper>
    );
}

export default CopyButton;
