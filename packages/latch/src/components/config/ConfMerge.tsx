import React, { useMemo } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import Checkbox from '@splunk/react-ui/Checkbox';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import Switch from '@splunk/react-ui/Switch';
import Table from '@splunk/react-ui/Table';
import Text from '@splunk/react-ui/Text';
import TextArea from '@splunk/react-ui/TextArea';
import { mixins, variables } from '@splunk/themes';

import CopyButton from '../CopyButton';
import { StatusBadge } from '../StatusDisplay';
import {
    CONF_MERGE_TYPES,
    confFileById,
    confMergeBtool,
    confMergeResolve,
    configFiles,
    emptyMergeLayers,
    mergeContext,
    mergeContextsFor,
    mergeableFiles,
    ordinalSuffix,
} from '../../services/confMergeService';
import type { MergeLayer, MergeLayerType } from '../../services/confMergeService';
import { mutedText } from '../../theme';

export interface ConfMergeState {
    file: string;
    context: string;
    app: string;
    user: string;
    onlyConflicts: boolean;
    layers: MergeLayer[];
}

export const INITIAL_MERGE: ConfMergeState = {
    file: 'inputs-conf',
    context: 'global',
    app: '',
    user: '',
    onlyConflicts: false,
    layers: emptyMergeLayers(),
};

const MAX_LAYERS = 12;

const Controls = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingMedium};
    align-items: flex-end;
    margin-bottom: ${variables.spacingMedium};

    > div {
        min-width: 200px;
    }
`;

const Layer = styled.fieldset`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingSmall} ${variables.spacingMedium} ${variables.spacingMedium};
    margin: 0 0 ${variables.spacingMedium};

    legend {
        padding: 0 ${variables.spacingXSmall};
        ${mixins.typography('body', { weight: 'semiBold' })};
    }
    textarea {
        font-family: ${variables.monoFontFamily};
    }
`;

const LayerControls = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall} ${variables.spacingMedium};
    align-items: flex-end;
    margin-bottom: ${variables.spacingSmall};

    > div {
        min-width: 170px;
    }
`;

const Path = styled.code`
    display: block;
    margin-bottom: ${variables.spacingSmall};
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const ReadOrder = styled.ol`
    margin: 0 0 ${variables.spacingMedium};
    padding-left: ${variables.spacingLarge};

    li {
        margin-bottom: ${variables.spacingXSmall};
    }
`;

const Muted = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Pre = styled.pre`
    overflow-x: auto;
    padding: ${variables.spacingSmall};
    background: ${variables.backgroundColorSection};
    border-radius: ${variables.borderRadius};
    font-family: ${variables.monoFontFamily};
`;

const precedenceLabel = (id: string) => configFiles.precedenceProfiles[id]?.label || id;

/**
 * Effective configuration: paste the same .conf file from each directory it
 * lives in and see which value Splunk uses for every setting, and why,
 * following Splunk's configuration file precedence for the chosen context.
 */
function ConfMerge({ value, onChange }: { value: ConfMergeState; onChange: (next: ConfMergeState) => void }): React.JSX.Element {
    const record = confFileById.get(value.file);
    const fileName = record?.filename || '<file>.conf';
    const contexts = mergeContextsFor(value.file);
    const contextId = contexts.includes(value.context) ? value.context : contexts[0];
    const ctx = mergeContext(contextId, value.app, value.user, value.layers);
    const result = useMemo(() => confMergeResolve(fileName, ctx, value.layers), [fileName, ctx.id, ctx.app, ctx.user, value.layers]); // eslint-disable-line react-hooks/exhaustive-deps
    const total = result.stanzas.reduce((n, s) => n + s.settings.length, 0);
    const overridden = result.stanzas.reduce((n, s) => n + s.settings.filter((x) => x.overridden.length).length, 0);
    const mixedNotes = record?.precedence?.includes('mixed-props') ? `${configFiles.precedenceProfiles['mixed-props'].notes.join(' ')} ` : '';

    const setLayer = (index: number, patch: Partial<MergeLayer>) =>
        onChange({ ...value, context: contextId, layers: value.layers.map((layer, i) => (i === index ? { ...layer, ...patch } : layer)) });

    const addLayer = () => {
        const last = value.layers[value.layers.length - 1];
        const type: MergeLayerType = last && (last.type === 'app-default' || last.type === 'app-local') ? last.type : 'app-local';
        onChange({ ...value, context: contextId, layers: [...value.layers, { type, app: '', user: '', exported: false, text: '' }] });
    };

    return (
        <div>
            <P>
                Paste the same <code>.conf</code> file from each directory it lives in (system default and local, an
                app&apos;s default and local, a user&apos;s directory) and see which value Splunk uses for every setting,
                and why. It follows Splunk&apos;s configuration file precedence, the order the Directory tree lists for
                each file. It doesn&apos;t model <code>props.conf</code>&apos;s ordering between{' '}
                <code>[source::]</code>, <code>[host::]</code> and source type stanzas, or <code>.meta</code> permissions
                beyond an app exporting its settings. It runs entirely in your browser: nothing you paste is saved or sent
                anywhere.
            </P>
            <Controls>
                <ControlGroup label="File" labelPosition="top">
                    <Select value={value.file} filter onChange={(_e, data) => onChange({ ...value, file: String(data.value) })}>
                        {mergeableFiles.map((file) => (
                            <Select.Option key={file.id} label={file.filename} value={file.id} />
                        ))}
                    </Select>
                </ControlGroup>
                <ControlGroup label="Context" labelPosition="top">
                    <Select value={contextId} onChange={(_e, data) => onChange({ ...value, context: String(data.value) })}>
                        {contexts.map((id) => (
                            <Select.Option key={id} label={precedenceLabel(id)} value={id} />
                        ))}
                    </Select>
                </ControlGroup>
                {(contextId === 'app-user' || contextId === 'single-app') && (
                    <ControlGroup label="Current app" labelPosition="top">
                        <Text value={value.app} placeholder="search" onChange={(_e, data) => onChange({ ...value, app: data.value })} />
                    </ControlGroup>
                )}
                {contextId === 'app-user' && (
                    <ControlGroup label="Current user" labelPosition="top">
                        <Text value={value.user} placeholder="admin" onChange={(_e, data) => onChange({ ...value, user: data.value })} />
                    </ControlGroup>
                )}
                <Button
                    appearance="secondary"
                    label="Load an example"
                    onClick={() =>
                        onChange({
                            ...value,
                            ...JSON.parse(JSON.stringify(configFiles.mergeExample)),
                        })
                    }
                />
                <Button appearance="secondary" label="Clear" onClick={() => onChange({ ...value, layers: emptyMergeLayers() })} />
            </Controls>
            <Message type="info">
                <P>{mixedNotes + (configFiles.mergeRules[contextId] || '')}</P>
            </Message>
            {value.layers.map((layer, index) => {
                const type = CONF_MERGE_TYPES[layer.type];
                const showExport = ctx.id === 'app-user' && /^app-/.test(layer.type) && (layer.app || '').trim() !== ctx.app;
                return (
                    // eslint-disable-next-line react/no-array-index-key
                    <Layer key={index}>
                        <legend>Layer {index + 1}</legend>
                        <LayerControls>
                            <ControlGroup label="Location" labelPosition="top">
                                <Select value={layer.type} onChange={(_e, data) => setLayer(index, { type: String(data.value) as MergeLayerType })}>
                                    {(Object.keys(CONF_MERGE_TYPES) as MergeLayerType[]).map((id) => (
                                        <Select.Option key={id} label={CONF_MERGE_TYPES[id].label} value={id} />
                                    ))}
                                </Select>
                            </ControlGroup>
                            {type.app && (
                                <ControlGroup label="App directory" labelPosition="top">
                                    <Text value={layer.app} placeholder="my_app" onChange={(_e, data) => setLayer(index, { app: data.value })} />
                                </ControlGroup>
                            )}
                            {type.user && (
                                <ControlGroup label="User" labelPosition="top">
                                    <Text value={layer.user} placeholder="admin" onChange={(_e, data) => setLayer(index, { user: data.value })} />
                                </ControlGroup>
                            )}
                            {showExport && (
                                <Checkbox checked={layer.exported} onChange={() => setLayer(index, { exported: !layer.exported })}>
                                    Exported to other apps
                                </Checkbox>
                            )}
                            <Button
                                appearance="secondary"
                                label="Remove"
                                aria-label={`Remove layer ${index + 1}`}
                                disabled={value.layers.length < 2}
                                onClick={() => onChange({ ...value, layers: value.layers.filter((_l, i) => i !== index) })}
                            />
                        </LayerControls>
                        <Path>{type.path(fileName, { app: (layer.app || '').trim(), user: (layer.user || '').trim() })}</Path>
                        <ControlGroup label={`Layer ${index + 1} contents`} labelPosition="top" hideLabel>
                            <TextArea
                                value={layer.text}
                                rowsMin={5}
                                rowsMax={16}
                                spellCheck={false}
                                onChange={(_e, data) => setLayer(index, { text: data.value })}
                            />
                        </ControlGroup>
                    </Layer>
                );
            })}
            <Button appearance="primary" label="Add a layer" disabled={value.layers.length >= MAX_LAYERS} onClick={addLayer} />

            <Heading level={4}>Read order</Heading>
            <ReadOrder>
                {result.active.map((p) => (
                    <li key={p.index}>
                        <strong>{p.name}</strong> <code>{p.path}</code> <Muted>layer {p.index + 1}</Muted>
                    </li>
                ))}
            </ReadOrder>
            {result.placed
                .filter((p) => p.ignored)
                .map((p) => (
                    <P key={`ignored-${p.index}`}>
                        <strong>Not read:</strong> layer {p.index + 1}, {p.name}: {p.ignored}
                    </P>
                ))}
            {total === 0 ? (
                <P>Paste settings into the layers above to see which value wins.</P>
            ) : (
                <div>
                    {result.dups.map((d) => (
                        <P key={`dup-${d.layer.index}-${d.stanza}-${d.key}-${d.line}`}>
                            <strong>Repeated:</strong> layer {d.layer.index + 1} sets <code>{d.key}</code> twice in{' '}
                            <code>[{d.stanza}]</code> (lines {d.first} and {d.line}); the later line wins.
                        </P>
                    ))}
                    <P>
                        {result.stanzas.length} stanza{result.stanzas.length === 1 ? '' : 's'}, {total} setting
                        {total === 1 ? '' : 's'}. <StatusBadge value={`${overridden} set in more than one layer`} kind="warn" />
                    </P>
                    <Switch
                        appearance="toggle"
                        selected={value.onlyConflicts}
                        onClick={() => onChange({ ...value, onlyConflicts: !value.onlyConflicts })}
                    >
                        Show only settings set in more than one layer
                    </Switch>
                    <Table stripeRows>
                        <Table.Caption>Effective settings</Table.Caption>
                        <Table.Head>
                            <Table.HeadCell>Setting</Table.HeadCell>
                            <Table.HeadCell>Effective value</Table.HeadCell>
                            <Table.HeadCell>Set by</Table.HeadCell>
                            <Table.HeadCell>Overridden</Table.HeadCell>
                        </Table.Head>
                        <Table.Body>
                            {result.stanzas.flatMap((s) => {
                                const settings = value.onlyConflicts ? s.settings.filter((x) => x.overridden.length) : s.settings;
                                if (value.onlyConflicts && !settings.length) return [];
                                const rows = [
                                    <Table.Row key={`stanza-${s.name}`}>
                                        <Table.Cell>
                                            <strong>
                                                <code>[{s.name}]</code>
                                            </strong>
                                        </Table.Cell>
                                        <Table.Cell />
                                        <Table.Cell />
                                        <Table.Cell />
                                    </Table.Row>,
                                    ...settings.map((x) => (
                                        <Table.Row key={`${s.name}-${x.key}`}>
                                            <Table.Cell>
                                                <code>{x.key}</code>
                                            </Table.Cell>
                                            <Table.Cell>
                                                <code>{x.value}</code>
                                            </Table.Cell>
                                            <Table.Cell>
                                                <strong>{x.layer.name}</strong>
                                                <br />
                                                <Muted>
                                                    {x.overridden.length ? `${ordinalSuffix(x.layer.rank || 0)} in the read order` : 'only layer that sets it'}
                                                </Muted>
                                            </Table.Cell>
                                            <Table.Cell>
                                                {x.overridden.length
                                                    ? x.overridden.map((o) => (
                                                        <div key={o.layer.index}>
                                                            <code>{o.value}</code> from {o.layer.name}: {o.why}.
                                                        </div>
                                                    ))
                                                    : '—'}
                                            </Table.Cell>
                                        </Table.Row>
                                    )),
                                ];
                                if (!settings.length) {
                                    rows.push(
                                        <Table.Row key={`${s.name}-none`}>
                                            <Table.Cell>No settings.</Table.Cell>
                                            <Table.Cell />
                                            <Table.Cell />
                                            <Table.Cell />
                                        </Table.Row>
                                    );
                                }
                                if (s.inherits.length && !value.onlyConflicts) {
                                    rows.push(
                                        <Table.Row key={`${s.name}-inherits`}>
                                            <Table.Cell>
                                                <Muted>Also inherits from [default]: {s.inherits.map((x) => x.key).join(', ')}</Muted>
                                            </Table.Cell>
                                            <Table.Cell />
                                            <Table.Cell />
                                            <Table.Cell />
                                        </Table.Row>
                                    );
                                }
                                return rows;
                            })}
                        </Table.Body>
                    </Table>
                    {value.onlyConflicts && overridden === 0 && <P>No setting is set in more than one layer.</P>}
                    <CollapsiblePanel title="Merged result, as btool --debug prints it" defaultOpen={false} headingLevel={4}>
                        <CopyButton text={confMergeBtool(result)} label="Copy" />
                        <Pre tabIndex={0} aria-label="Merged result, as btool prints it">
                            {confMergeBtool(result)}
                        </Pre>
                    </CollapsiblePanel>
                </div>
            )}
        </div>
    );
}

export default ConfMerge;
