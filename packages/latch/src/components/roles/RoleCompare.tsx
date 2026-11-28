import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import RadioBar from '@splunk/react-ui/RadioBar';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import { variables } from '@splunk/themes';

import { capabilityDescription, compareRoles, orderedRoles, roles } from '../../services/rolesService';
import { downloadFile, toCsv } from '../../utils/csv';

/** A role from the audited authorize.conf, available to compare alongside the built-in roles. */
export interface CustomRole {
    name: string;
    capabilities: Set<string>;
}

const AUDITED_PREFIX = 'audit:';

const Controls = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    align-items: flex-end;
    flex-wrap: wrap;
    margin-bottom: ${variables.spacingMedium};

    > div {
        min-width: 260px;
    }
`;

type CompareView = 'diff' | 'onlyA' | 'onlyB' | 'both';

interface RoleCompareProps {
    roleA: string;
    roleB: string;
    onChange: (roleA: string, roleB: string) => void;
    customRoles: CustomRole[];
}

/** Compares two roles' capabilities: which only one has, and which they share. */
function RoleCompare({ roleA, roleB, onChange, customRoles }: RoleCompareProps): React.JSX.Element {
    const [view, setView] = useState<CompareView>('diff');
    const custom = useMemo(() => new Map(customRoles.map((role) => [role.name, role])), [customRoles]);

    const lookup = (value: string) =>
        value.startsWith(AUDITED_PREFIX) ? custom.get(value.slice(AUDITED_PREFIX.length)) : roles.get(value);
    const label = (value: string) =>
        value.startsWith(AUDITED_PREFIX) ? `${value.slice(AUDITED_PREFIX.length)} (your authorize.conf)` : value;
    const describe = (cap: string) => capabilityDescription.get(cap) || 'Not in the reference matrix';

    // Built-in roles only: an audited role's platform is unknown.
    const platformA = roles.get(roleA)?.platform;
    const platformB = roles.get(roleB)?.platform;
    const infoA = roleA ? lookup(roleA) : undefined;
    const infoB = roleB ? lookup(roleB) : undefined;
    const comparison = infoA && infoB && roleA !== roleB ? compareRoles(infoA.capabilities, infoB.capabilities) : null;

    const rows: Array<[string, boolean, boolean]> = !comparison
        ? []
        : {
            onlyA: comparison.onlyA.map((cap): [string, boolean, boolean] => [cap, true, false]),
            onlyB: comparison.onlyB.map((cap): [string, boolean, boolean] => [cap, false, true]),
            both: comparison.both.map((cap): [string, boolean, boolean] => [cap, true, true]),
            diff: [
                ...comparison.onlyA.map((cap): [string, boolean, boolean] => [cap, true, false]),
                ...comparison.onlyB.map((cap): [string, boolean, boolean] => [cap, false, true]),
            ],
        }[view];

    const roleOptions = (
        <>
            <Select.Option label="Choose a role" value="" />
            {orderedRoles().map((role) => (
                <Select.Option key={role.name} label={`${role.name} — ${role.platform} (${role.capabilities.size})`} value={role.name} />
            ))}
            {customRoles.map((role) => (
                <Select.Option
                    key={`${AUDITED_PREFIX}${role.name}`}
                    label={`${role.name} (your authorize.conf, ${role.capabilities.size})`}
                    value={`${AUDITED_PREFIX}${role.name}`}
                />
            ))}
        </>
    );

    const exportCsv = () => {
        if (!comparison) return;
        const nameA = label(roleA);
        const nameB = label(roleB);
        const status = (inA: boolean, inB: boolean) => {
            if (inA && inB) return 'In both';
            return inA ? `Only ${nameA}` : `Only ${nameB}`;
        };
        const csv = toCsv(
            ['Capability', 'What it lets you do', nameA, nameB, 'Result'],
            rows.map(([cap, inA, inB]) => [cap, describe(cap), inA ? 'Yes' : 'No', inB ? 'Yes' : 'No', status(inA, inB)])
        );
        const slug = (value: string) => value.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
        downloadFile(`Splunk-Role-Comparison-${slug(nameA)}-vs-${slug(nameB)}.csv`, csv);
    };

    return (
        <div>
            <P>Pick two roles to see which capabilities only one of them has and which they share.</P>
            <Controls>
                <ControlGroup label="Role A" labelPosition="top">
                    <Select value={roleA} onChange={(_event, data) => onChange(String(data.value), roleB)} filter>
                        {roleOptions}
                    </Select>
                </ControlGroup>
                <Button
                    label="Swap roles"
                    onClick={() => {
                        onChange(roleB, roleA);
                        if (view === 'onlyA') setView('onlyB');
                        else if (view === 'onlyB') setView('onlyA');
                    }}
                />
                <ControlGroup label="Role B" labelPosition="top">
                    <Select value={roleB} onChange={(_event, data) => onChange(roleA, String(data.value))} filter>
                        {roleOptions}
                    </Select>
                </ControlGroup>
            </Controls>
            {!comparison ? (
                <P>
                    {roleA && roleA === roleB
                        ? 'Both selections are the same role -- pick a different role for A or B.'
                        : 'Pick two different roles to compare.'}
                </P>
            ) : (
                <>
                    {platformA && platformB && platformA !== platformB && (
                        <Message type="info">
                            <P>
                                These roles are on different platforms ({platformA} and {platformB}), so some differences are
                                capabilities that only exist on one platform rather than access one role lacks.
                            </P>
                        </Message>
                    )}
                    <Controls>
                        <RadioBar value={view} onChange={(_event, data) => setView(data.value as CompareView)}>
                            <RadioBar.Option value="diff" label={`Differences (${comparison.onlyA.length + comparison.onlyB.length})`} />
                            <RadioBar.Option value="onlyA" label={`Only A (${comparison.onlyA.length})`} />
                            <RadioBar.Option value="onlyB" label={`Only B (${comparison.onlyB.length})`} />
                            <RadioBar.Option value="both" label={`In both (${comparison.both.length})`} />
                        </RadioBar>
                        <Button appearance="secondary" label="Export comparison CSV" onClick={exportCsv} />
                    </Controls>
                    {rows.length === 0 ? (
                        <P>No capabilities in this view.</P>
                    ) : (
                        <Table stripeRows>
                            <Table.Head>
                                <Table.HeadCell>Capability</Table.HeadCell>
                                <Table.HeadCell>What it lets you do</Table.HeadCell>
                                <Table.HeadCell>A: {label(roleA)}</Table.HeadCell>
                                <Table.HeadCell>B: {label(roleB)}</Table.HeadCell>
                            </Table.Head>
                            <Table.Body>
                                {rows.map(([cap, inA, inB]) => (
                                    <Table.Row key={cap}>
                                        <Table.Cell>
                                            <code>{cap}</code>
                                        </Table.Cell>
                                        <Table.Cell>{describe(cap)}</Table.Cell>
                                        <Table.Cell>{inA ? 'Yes' : '—'}</Table.Cell>
                                        <Table.Cell>{inB ? 'Yes' : '—'}</Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table>
                    )}
                </>
            )}
        </div>
    );
}

export default RoleCompare;
export { AUDITED_PREFIX };
