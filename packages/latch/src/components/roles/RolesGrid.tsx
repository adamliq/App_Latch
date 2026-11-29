import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import P from '@splunk/react-ui/Paragraph';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Select from '@splunk/react-ui/Select';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import {
    ROLE_GRID_PLATFORM_ORDER,
    ROLE_PLATFORM_SHORT,
    capabilityDescription,
    orderedRoles,
    roleGridRows,
    roleRows,
} from '../../services/rolesService';
import type { GridCoverage, GridSort } from '../../services/rolesService';
import { downloadFile, toCsv } from '../../utils/csv';
import { mutedText } from '../../theme';

const Controls = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    flex-wrap: wrap;
    align-items: flex-end;
    margin-bottom: ${variables.spacingMedium};

    > div {
        min-width: 200px;
    }
`;

const Scroll = styled.div`
    overflow: auto;
    max-height: 70vh;
    border: 1px solid ${variables.borderColorWeak};

    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
    }
`;

const Grid = styled.table`
    border-collapse: separate;
    border-spacing: 0;
    ${mixins.typography('smallBody')};

    th,
    td {
        border-bottom: 1px solid ${variables.borderColorWeak};
        border-right: 1px solid ${variables.borderColorWeak};
        padding: ${variables.spacingXSmall} ${variables.spacingSmall};
        background: ${variables.backgroundColorPage};
    }
    thead th {
        position: sticky;
        top: 0;
        z-index: 1;
        background: ${variables.backgroundColorSection};
        vertical-align: bottom;
        white-space: nowrap;
    }
    tbody th {
        position: sticky;
        left: 0;
        text-align: left;
        font-weight: ${variables.fontWeightNormal};
        white-space: nowrap;
    }
    thead th:first-child {
        left: 0;
        z-index: 2;
    }
    td {
        text-align: center;
    }
    small {
        display: block;
        color: ${mutedText};
    }
`;

/** Role × capability grid: which roles hold each capability, side by side. */
function RolesGrid(): React.JSX.Element {
    const [platform, setPlatform] = useState('Splunk On-premises');
    const [coverage, setCoverage] = useState<GridCoverage>('all');
    const [sort, setSort] = useState<GridSort>('shared');
    const [query, setQuery] = useState('');

    const columns = useMemo(() => orderedRoles(platform), [platform]);
    const rows = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const capabilities = roleRows
            .filter((row) => !platform || row.Platform === platform)
            .map((row) => row.Capability)
            .filter((cap) => !needle || `${cap} ${capabilityDescription.get(cap) ?? ''}`.toLowerCase().includes(needle));
        return roleGridRows(columns, capabilities, coverage, sort);
    }, [columns, platform, coverage, sort, query]);

    const exportCsv = () => {
        const csv = toCsv(
            ['Capability', 'Roles holding it', ...columns.map((column) => column.name)],
            rows.map((row) => [
                row.capability,
                row.holders.length,
                ...columns.map((column) => (column.capabilities.has(row.capability) ? 'Yes' : '')),
            ])
        );
        downloadFile(`Splunk-Role-Capability-Grid${platform ? `-${platform.replace(/\W+/g, '-')}` : ''}.csv`, csv);
    };

    return (
        <div>
            <Controls>
                <ControlGroup label="Platform" labelPosition="top">
                    <Select value={platform} onChange={(_event, data) => setPlatform(String(data.value))}>
                        <Select.Option label="All platforms" value="" />
                        {ROLE_GRID_PLATFORM_ORDER.map((name) => (
                            <Select.Option key={name} label={name} value={name} />
                        ))}
                    </Select>
                </ControlGroup>
                <ControlGroup label="Show" labelPosition="top">
                    <Select value={coverage} onChange={(_event, data) => setCoverage(data.value as GridCoverage)}>
                        <Select.Option label="All capabilities" value="all" />
                        <Select.Option label="Held by only one role" value="one" />
                        <Select.Option label="Held by every role shown" value="every" />
                    </Select>
                </ControlGroup>
                <ControlGroup label="Sort" labelPosition="top">
                    <Select value={sort} onChange={(_event, data) => setSort(data.value as GridSort)}>
                        <Select.Option label="Most shared first" value="shared" />
                        <Select.Option label="Most unique first" value="unique" />
                        <Select.Option label="Name" value="name" />
                    </Select>
                </ControlGroup>
                <ControlGroup label="Search capabilities" labelPosition="top">
                    <Text value={query} onChange={(_event, data) => setQuery(data.value)} canClear />
                </ControlGroup>
                <Button appearance="secondary" label="Export grid CSV" onClick={exportCsv} disabled={!rows.length} />
            </Controls>
            <P aria-live="polite">
                {rows.length} capabilities across {columns.length} roles
            </P>
            {/* Focusable so keyboard users can scroll the grid. */}
            <Scroll tabIndex={0} role="region" aria-label="Role by capability grid">
                <Grid>
                    <caption>
                        <ScreenReaderContent>Capabilities held by each role</ScreenReaderContent>
                    </caption>
                    <thead>
                        <tr>
                            <th scope="col">Capability</th>
                            {columns.map((column) => (
                                <th scope="col" key={column.name}>
                                    {column.name}
                                    <small>
                                        {ROLE_PLATFORM_SHORT[column.platform] || column.platform} · {column.capabilities.size}
                                    </small>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.capability}>
                                <th scope="row" title={capabilityDescription.get(row.capability)}>
                                    <code>{row.capability}</code>
                                </th>
                                {columns.map((column) => (
                                    <td key={column.name}>
                                        {column.capabilities.has(row.capability) ? (
                                            <span aria-label="Yes">✓</span>
                                        ) : (
                                            <ScreenReaderContent>No</ScreenReaderContent>
                                        )}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </Grid>
            </Scroll>
        </div>
    );
}

export default RolesGrid;
