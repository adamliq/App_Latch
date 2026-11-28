import React, { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Heading from '@splunk/react-ui/Heading';
import TabLayout from '@splunk/react-ui/TabLayout';
import Table from '@splunk/react-ui/Table';

import FilterableTable from '../components/FilterableTable';
import type { TableColumn, TableFilter } from '../components/FilterableTable';
import RoleAudit from '../components/roles/RoleAudit';
import RoleBuilder, { EMPTY_BUILDER } from '../components/roles/RoleBuilder';
import RoleCompare, { AUDITED_PREFIX } from '../components/roles/RoleCompare';
import RoleFinder from '../components/roles/RoleFinder';
import RolesGrid from '../components/roles/RolesGrid';
import StaticContentPage from './StaticContentPage';
import { auditAuthorizeConf, roleGrantCategory, roleRows, unassignedCapabilities } from '../services/rolesService';
import type { RoleBuilderInput, RoleRow } from '../services/rolesService';
import type { RichNode } from '../types/richContent';

const GRANT_LABELS: Record<string, string> = {
    added: 'Added by this role',
    inherited: 'Inherited (importRoles)',
    unrecorded: 'Not recorded',
};

const columns: TableColumn<RoleRow>[] = [
    { key: 'role', label: 'Role', value: (row) => row.Role },
    { key: 'platform', label: 'Platform', value: (row) => row.Platform },
    { key: 'capability', label: 'Capability', value: (row) => row.Capability, render: (row) => <code>{row.Capability}</code> },
    { key: 'granted', label: 'Granted how', value: (row) => row['Granted how'] },
    { key: 'description', label: 'What it lets you do', value: (row) => row['What it lets you do'], sortable: false },
    { key: 'priv', label: 'Priv', value: (row) => row.Priv, width: 60 },
    { key: 'source', label: 'Source / notes', value: (row) => row['Source / Notes'], sortable: false },
];

const filters: TableFilter<RoleRow>[] = [
    { key: 'role', label: 'Role', values: (row) => row.Role },
    { key: 'platform', label: 'Platform', values: (row) => row.Platform },
    { key: 'capability', label: 'Capability', values: (row) => row.Capability },
    { key: 'priv', label: 'Privileged', values: (row) => row.Priv },
    {
        key: 'granted',
        label: 'Granted how',
        values: (row) => roleGrantCategory(row['Granted how']),
        options: ['added', 'inherited', 'unrecorded'],
        optionLabel: (value) => GRANT_LABELS[value] ?? value,
    },
];

function isRoleToolsShell(node: RichNode): boolean {
    if (!Array.isArray(node)) return false;
    const props = node[1];
    return node[0] === 'section' && typeof props === 'object' && !Array.isArray(props) && (props as Record<string, unknown>)['aria-label'] === 'Role tools';
}

/** Roles & capabilities: the assignment matrix, a role × capability grid, and the role tools. */
function RolesPage(): React.JSX.Element {
    const [searchParams] = useSearchParams();
    const capabilityParam = searchParams.get('capability') ?? '';
    const roleParam = searchParams.get('role') ?? '';
    const toolsRef = useRef<HTMLDivElement>(null);

    const [tool, setTool] = useState('compare');
    const [view, setView] = useState('table');
    const [compare, setCompare] = useState<[string, string]>(['', '']);
    const [finderSelection, setFinderSelection] = useState<string[]>([]);
    const [builder, setBuilder] = useState<RoleBuilderInput>(EMPTY_BUILDER);
    const [auditText, setAuditText] = useState('');

    const customRoles = useMemo(
        () =>
            auditText.trim()
                ? auditAuthorizeConf(auditText).results.map((role) => ({ name: role.name, capabilities: role.effective }))
                : [],
        [auditText]
    );

    const showTool = (id: string) => {
        setTool(id);
        toolsRef.current?.scrollIntoView?.({ block: 'start' });
    };

    return (
        <StaticContentPage
            pageKey="refRoles"
            title="Roles & capabilities"
            bodyFilter={(node) => !isRoleToolsShell(node)}
            slots={{
                rolesTableView: (
                    <TabLayout activePanelId={view} onChange={(_event, data) => setView(String(data.activePanelId))}>
                        <TabLayout.Panel label="Assignments table" panelId="table">
                            <FilterableTable
                                key={`${capabilityParam}|${roleParam}`}
                                rows={roleRows}
                                columns={columns}
                                filters={filters}
                                initialFilters={{ capability: capabilityParam, role: roleParam }}
                                caption="Splunk role and capability assignments"
                                noun="assignments"
                                searchPlaceholder="Search roles, capabilities and descriptions"
                                exportFileName="splunk-role-capabilities"
                            />
                        </TabLayout.Panel>
                        <TabLayout.Panel label="Role × capability grid" panelId="grid">
                            <RolesGrid />
                        </TabLayout.Panel>
                    </TabLayout>
                ),
                rolesUnassignedCount: String(unassignedCapabilities.length),
                rolesUnassignedBody: (
                    <Table stripeRows>
                        <Table.Head>
                            <Table.HeadCell>Capability</Table.HeadCell>
                            <Table.HeadCell>What it lets you do</Table.HeadCell>
                            <Table.HeadCell>Internal role</Table.HeadCell>
                        </Table.Head>
                        <Table.Body>
                            {unassignedCapabilities.map((row) => (
                                <Table.Row key={row.capability}>
                                    <Table.Cell>
                                        <code>{row.capability}</code>
                                    </Table.Cell>
                                    <Table.Cell>{row.description}</Table.Cell>
                                    <Table.Cell>{row.internalRole || '—'}</Table.Cell>
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table>
                ),
            }}
        >
            <div ref={toolsRef}>
                <Heading level={3}>Role tools</Heading>
                <TabLayout activePanelId={tool} onChange={(_event, data) => setTool(String(data.activePanelId))}>
                    <TabLayout.Panel label="Compare two roles" panelId="compare">
                        <RoleCompare
                            roleA={compare[0]}
                            roleB={compare[1]}
                            onChange={(a, b) => setCompare([a, b])}
                            customRoles={customRoles}
                        />
                    </TabLayout.Panel>
                    <TabLayout.Panel label="Which role do I need?" panelId="finder">
                        <RoleFinder
                            selected={finderSelection}
                            onChange={setFinderSelection}
                            onBuild={(imports, capabilities) => {
                                setBuilder({ ...EMPTY_BUILDER, name: builder.name, imports, added: capabilities });
                                showTool('builder');
                            }}
                        />
                    </TabLayout.Panel>
                    <TabLayout.Panel label="Build a custom role" panelId="builder">
                        <RoleBuilder value={builder} onChange={setBuilder} />
                    </TabLayout.Panel>
                    <TabLayout.Panel label="Audit authorize.conf" panelId="audit">
                        <RoleAudit
                            text={auditText}
                            onTextChange={setAuditText}
                            onEditInBuilder={(name, imports, capabilities) => {
                                setBuilder({ ...EMPTY_BUILDER, name, imports, added: capabilities });
                                showTool('builder');
                            }}
                            onCompare={(auditedRole, builtinRole) => {
                                setCompare([`${AUDITED_PREFIX}${auditedRole}`, builtinRole]);
                                showTool('compare');
                            }}
                        />
                    </TabLayout.Panel>
                </TabLayout>
            </div>
        </StaticContentPage>
    );
}

export default RolesPage;
