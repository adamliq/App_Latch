import React, { useMemo } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import Checkbox from '@splunk/react-ui/Checkbox';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import CapabilityPicker from './CapabilityPicker';
import CopyButton from '../CopyButton';
import {
    ROLE_PLATFORM_SHORT,
    buildRoleStanza,
    isTemplateRole,
    orderedRoles,
    splunkRoleName,
} from '../../services/rolesService';
import type { RoleBuilderInput } from '../../services/rolesService';
import { downloadFile } from '../../utils/csv';

const Imports = styled.fieldset`
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingSmall} ${variables.spacingMedium};
    margin: 0 0 ${variables.spacingMedium};
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: ${variables.spacingXSmall} ${variables.spacingMedium};

    legend {
        ${mixins.typography('body', { weight: 'semiBold' })};
        padding: 0 ${variables.spacingXSmall};
    }
`;

const Conf = styled.pre`
    ${mixins.typography('monoSmallBody')};
    background: ${variables.backgroundColorSection};
    border: 1px solid ${variables.borderColorWeak};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    white-space: pre-wrap;
    margin: ${variables.spacingSmall} 0;
`;

const Row = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    flex-wrap: wrap;

    > div {
        flex: 1 1 260px;
    }
`;

const importableRoles = orderedRoles().filter((role) => !isTemplateRole(role.name));

export const EMPTY_BUILDER: RoleBuilderInput = { name: '', imports: [], indexesAllowed: '', indexesDefault: '', added: [] };

interface RoleBuilderProps {
    value: RoleBuilderInput;
    onChange: (value: RoleBuilderInput) => void;
}

/** Builds an authorize.conf stanza for a custom role. */
function RoleBuilder({ value, onChange }: RoleBuilderProps): React.JSX.Element {
    const output = useMemo(() => buildRoleStanza(value), [value]);
    const locked = useMemo(
        () => new Map([...output.inherited].map(([cap, role]) => [cap, `inherited from ${splunkRoleName(role)}`])),
        [output.inherited]
    );
    const added = value.added.filter((cap) => !locked.has(cap));
    const set = (patch: Partial<RoleBuilderInput>) => onChange({ ...value, ...patch });
    const fileName = `authorize-role_${/^[a-z0-9_-]+$/.test(value.name.trim()) ? value.name.trim() : 'custom'}.conf`;

    return (
        <div>
            <P>
                Start from built-in roles to import, add capabilities, and copy the generated <code>authorize.conf</code>{' '}
                stanza.
            </P>
            <Row>
                <ControlGroup
                    label="Role name"
                    labelPosition="top"
                    help={
                        output.validName
                            ? 'Lowercase letters, numbers, underscores and hyphens.'
                            : 'Use lowercase letters, numbers, underscores and hyphens only (no spaces or capitals).'
                    }
                    error={!output.validName}
                >
                    <Text value={value.name} onChange={(_event, data) => set({ name: data.value })} placeholder="soc_tier1" />
                </ControlGroup>
                <ControlGroup label="srchIndexesAllowed" labelPosition="top" help="Semicolon-separated; wildcards allowed.">
                    <Text value={value.indexesAllowed} onChange={(_event, data) => set({ indexesAllowed: data.value })} placeholder="main;security_*" />
                </ControlGroup>
                <ControlGroup label="srchIndexesDefault" labelPosition="top">
                    <Text value={value.indexesDefault} onChange={(_event, data) => set({ indexesDefault: data.value })} placeholder="security_events" />
                </ControlGroup>
            </Row>
            <Imports>
                <legend>Import roles (importRoles)</legend>
                {importableRoles.map((role) => (
                    <Checkbox
                        key={role.name}
                        checked={value.imports.includes(role.name)}
                        onChange={() =>
                            set({
                                imports: value.imports.includes(role.name)
                                    ? value.imports.filter((name) => name !== role.name)
                                    : [...value.imports, role.name],
                            })
                        }
                    >
                        {splunkRoleName(role.name)} ({ROLE_PLATFORM_SHORT[role.platform] || role.platform}, {role.capabilities.size})
                    </Checkbox>
                ))}
            </Imports>
            <CapabilityPicker
                label="Add capabilities"
                values={added}
                onChange={(next) => set({ added: next })}
                locked={locked}
            />
            <P>{output.summary}</P>
            {output.warningGaps.map((gap, index) => (
                <Message key={gap.capability} type="warning">
                    <P>
                        {output.warnings[index]}{' '}
                        <Button
                            appearance="subtle"
                            label={`Add ${gap.missing.join(' and ')}`}
                            onClick={() => set({ added: [...value.added, ...gap.missing] })}
                        />
                    </P>
                </Message>
            ))}
            {/* Focusable so keyboard users can scroll a long stanza. */}
            <Conf tabIndex={0} aria-label="Generated authorize.conf stanza">
                {output.conf}
            </Conf>
            <Row>
                <div>
                    <CopyButton text={output.conf} label="Copy stanza" appearance="primary" />{' '}
                    <Button label="Download .conf" onClick={() => downloadFile(fileName, `${output.conf}\n`, 'text/plain;charset=utf-8')} />{' '}
                    <Button appearance="subtle" label="Reset" onClick={() => onChange(EMPTY_BUILDER)} />
                </div>
            </Row>
            <P>{output.note}</P>
        </div>
    );
}

export default RoleBuilder;
