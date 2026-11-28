import React from 'react';
import Button from '@splunk/react-ui/Button';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import Table from '@splunk/react-ui/Table';

import CapabilityPicker from './CapabilityPicker';
import { findRolesFor, isTemplateRole, missingPrerequisites, prerequisiteMessage, roles } from '../../services/rolesService';

interface RoleFinderProps {
    selected: string[];
    onChange: (selected: string[]) => void;
    /** Opens the custom role builder with these imports and added capabilities. */
    onBuild: (imports: string[], capabilities: string[]) => void;
}

/** "Which role do I need?": the smallest built-in role holding every selected capability. */
function RoleFinder({ selected, onChange, onBuild }: RoleFinderProps): React.JSX.Element {
    const n = selected.length;
    const result = n ? findRolesFor(selected) : null;
    const gaps = n ? missingPrerequisites(new Set(selected)) : [];

    return (
        <div>
            <P>Tick one or more capabilities to see which roles have them.</P>
            <CapabilityPicker label="Capabilities you need" values={selected} onChange={onChange} />
            {gaps.map((gap) => (
                <Message key={gap.capability} type="warning">
                    <P>
                        {prerequisiteMessage(gap)}{' '}
                        <Button appearance="subtle" label={`Add ${gap.missing.join(' and ')}`} onClick={() => onChange([...selected, ...gap.missing])} />
                    </P>
                </Message>
            ))}
            {result && result.full.length > 0 && (
                <>
                    <P>
                        <strong>{result.full.length}</strong> role{result.full.length === 1 ? ' has' : 's have'} all {n} capabilit
                        {n === 1 ? 'y' : 'ies'}. The first is the smallest fit.
                    </P>
                    <Table stripeRows>
                        <Table.Head>
                            <Table.HeadCell>Role</Table.HeadCell>
                            <Table.HeadCell>Platform</Table.HeadCell>
                            <Table.HeadCell>Capabilities in role</Table.HeadCell>
                            <Table.HeadCell>Also grants</Table.HeadCell>
                        </Table.Head>
                        <Table.Body>
                            {result.full.map((role) => (
                                <Table.Row key={role.name}>
                                    <Table.Cell>{role.name}</Table.Cell>
                                    <Table.Cell>{role.platform}</Table.Cell>
                                    <Table.Cell>{role.capabilities.size}</Table.Cell>
                                    <Table.Cell>{role.capabilities.size - n} more</Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table>
                </>
            )}
            {result && result.full.length === 0 && (
                <>
                    <P>
                        {n === 1 ? 'No role has this capability by default.' : `No single role has all ${n} capabilities.`}
                        {result.partial.length ? ' These come closest:' : ''}
                    </P>
                    {result.partial.length > 0 && (
                        <Table stripeRows>
                            <Table.Head>
                                <Table.HeadCell>Role</Table.HeadCell>
                                <Table.HeadCell>Platform</Table.HeadCell>
                                <Table.HeadCell>Has</Table.HeadCell>
                                <Table.HeadCell>Missing</Table.HeadCell>
                                <Table.HeadCell>Build from it</Table.HeadCell>
                            </Table.Head>
                            <Table.Body>
                                {result.partial.map((role) => (
                                    <Table.Row key={role.name}>
                                        <Table.Cell>{role.name}</Table.Cell>
                                        <Table.Cell>{role.platform}</Table.Cell>
                                        <Table.Cell>
                                            {role.covered} of {n}
                                        </Table.Cell>
                                        <Table.Cell>{role.missing.join(', ')}</Table.Cell>
                                        <Table.Cell>
                                            {!isTemplateRole(role.name) && (
                                                <Button
                                                    appearance="subtle"
                                                    label={`Build from ${role.name}`}
                                                    onClick={() =>
                                                        onBuild(
                                                            [role.name],
                                                            selected.filter((cap) => !roles.get(role.name)?.capabilities.has(cap))
                                                        )
                                                    }
                                                />
                                            )}
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table>
                    )}
                </>
            )}
            {n > 0 && (
                <Button
                    appearance="primary"
                    label={n === 1 ? 'Build a role with just this capability' : `Build a role with only these ${n}`}
                    onClick={() => onBuild([], selected)}
                />
            )}
        </div>
    );
}

export default RoleFinder;
