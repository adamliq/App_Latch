import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import List from '@splunk/react-ui/List';
import RadioBar from '@splunk/react-ui/RadioBar';
import Select from '@splunk/react-ui/Select';
import Switch from '@splunk/react-ui/Switch';
import { mixins, variables } from '@splunk/themes';

import CopyButton from './CopyButton';
import {
    API_OUTPUT_MODE_DEFAULT,
    API_OUTPUT_MODE_PRODUCTS,
    apiAuthOptions,
    apiBaseOptions,
    apiRequestBody,
    apiRequestNotes,
    apiRequestSnippet,
    apiRequestUrl,
    orderedMethods,
    preferredAuthIndex,
} from '../services/splunkApiService';
import type { ApiEndpoint, SnippetFormat } from '../services/splunkApiService';
import { mutedText } from '../theme';

const Snippet = styled.pre`
    ${mixins.typography('monoSmallBody')};
    white-space: pre-wrap;
    word-break: break-all;
    background: ${variables.backgroundColorSection};
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    margin: ${variables.spacingSmall} 0;
`;

const Notes = styled.div`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
    margin-top: ${variables.spacingMedium};
`;

const FORMATS: Array<{ value: SnippetFormat; label: string }> = [
    { value: 'curl', label: 'curl' },
    { value: 'powershell', label: 'PowerShell' },
    { value: 'python', label: 'Python' },
];

/** Builds a copy-ready request for one REST endpoint (path, method, base URL, auth, format). */
function ApiRequestBuilder({ endpoint }: { endpoint: ApiEndpoint }): React.JSX.Element {
    const paths = endpoint.paths ?? [];
    const methods = orderedMethods(endpoint);
    const bases = apiBaseOptions(endpoint);
    const auths = apiAuthOptions(endpoint.component);
    const supportsOutputMode = API_OUTPUT_MODE_PRODUCTS.includes(endpoint.component);

    const [pathIndex, setPathIndex] = useState(0);
    const [method, setMethod] = useState(methods[0]);
    const [baseIndex, setBaseIndex] = useState(0);
    const [authIndex, setAuthIndex] = useState(auths.length ? preferredAuthIndex(auths) : -1);
    const [outputMode, setOutputMode] = useState(API_OUTPUT_MODE_DEFAULT.includes(endpoint.component));
    const [format, setFormat] = useState<SnippetFormat>('curl');

    const path = paths[pathIndex] ?? '';
    const base = bases[baseIndex] ?? bases[0];
    const auth = authIndex >= 0 ? auths[authIndex] ?? null : null;
    const body = apiRequestBody(endpoint, path, method);
    const snippet = useMemo(
        () =>
            base
                ? apiRequestSnippet({
                    format,
                    method,
                    url: apiRequestUrl(base.url, path, supportsOutputMode && outputMode),
                    auth,
                    body,
                })
                : '',
        [base, format, method, path, supportsOutputMode, outputMode, auth, body]
    );

    return (
        <div>
            {paths.length > 1 && (
                <ControlGroup label="Path" labelPosition="top">
                    <Select value={pathIndex} onChange={(_event, data) => setPathIndex(Number(data.value))}>
                        {paths.map((p, i) => (
                            <Select.Option key={p} label={p} value={i} />
                        ))}
                    </Select>
                </ControlGroup>
            )}
            <ControlGroup label="Method" labelPosition="top">
                <Select value={method} onChange={(_event, data) => setMethod(String(data.value))}>
                    {methods.map((m) => (
                        <Select.Option key={m} label={m} value={m} />
                    ))}
                </Select>
            </ControlGroup>
            {bases.length > 0 && (
                <ControlGroup label="Base URL" labelPosition="top">
                    <Select value={baseIndex} onChange={(_event, data) => setBaseIndex(Number(data.value))}>
                        {bases.map((b, i) => (
                            <Select.Option key={b.url} label={b.where ? `${b.where}: ${b.url}` : b.url} value={i} />
                        ))}
                    </Select>
                </ControlGroup>
            )}
            {auths.length > 0 && (
                <ControlGroup label="Authentication" labelPosition="top">
                    <Select value={authIndex} onChange={(_event, data) => setAuthIndex(Number(data.value))}>
                        {auths.map((a, i) => (
                            <Select.Option key={a.label} label={a.label} value={i} />
                        ))}
                    </Select>
                </ControlGroup>
            )}
            {supportsOutputMode && (
                <Switch selected={outputMode} onClick={() => setOutputMode((v) => !v)} appearance="checkbox">
                    Add output_mode=json
                </Switch>
            )}
            <ControlGroup label="Format" labelPosition="top">
                <RadioBar value={format} onChange={(_event, data) => setFormat(data.value as SnippetFormat)}>
                    {FORMATS.map((f) => (
                        <RadioBar.Option key={f.value} value={f.value} label={f.label} />
                    ))}
                </RadioBar>
            </ControlGroup>
            {/* Focusable so keyboard users can scroll long snippets. */}
            <Snippet tabIndex={0} aria-label={`${format} request`}>
                {snippet}
            </Snippet>
            <CopyButton text={snippet} label="Copy request" appearance="primary" />
            {base && (
                <Notes>
                    <List>
                        {apiRequestNotes(endpoint, base, auth, body !== null).map((note) => (
                            <List.Item key={note}>{note}</List.Item>
                        ))}
                    </List>
                </Notes>
            )}
        </div>
    );
}

export default ApiRequestBuilder;
