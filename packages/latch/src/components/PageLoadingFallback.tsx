import React from 'react';
import WaitSpinner from '@splunk/react-ui/WaitSpinner';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import { mutedText } from '../theme';

const Wrapper = styled.div`
    display: flex;
    align-items: center;
    gap: ${variables.spacingMedium};
    padding: calc(${variables.spacing} * 4);
    color: ${mutedText};
`;

function PageLoadingFallback(): React.JSX.Element {
    return (
        <Wrapper>
            <WaitSpinner size="medium" screenReaderText="Loading page" />
            <span aria-hidden="true">Loading…</span>
        </Wrapper>
    );
}

export default PageLoadingFallback;
