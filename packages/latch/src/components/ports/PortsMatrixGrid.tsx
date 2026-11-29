import React, { useMemo, useRef, useState } from 'react';
import styled, { css } from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import DefinitionList from '@splunk/react-ui/DefinitionList';
import Message from '@splunk/react-ui/Message';
import Modal from '@splunk/react-ui/Modal';
import P from '@splunk/react-ui/Paragraph';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Select from '@splunk/react-ui/Select';
import Switch from '@splunk/react-ui/Switch';
import Text from '@splunk/react-ui/Text';
import Lock from '@splunk/react-icons/Lock';
import { mixins, variables } from '@splunk/themes';

import { renderDefinitionRows } from '../DefinitionRows';
import { InternalLink } from '../RichContent';
import {
    GRID_CSV_FILE,
    cellAt,
    displayCell,
    displayFlow,
    firewallRulesCsv,
    flowForCell,
    flowTypes,
    gridComponents,
    gridCsv,
    gridGroups,
    gridState,
    portOverrideSummary,
    tlsBadges,
    tlsLegend,
    tlsStatus,
} from '../../services/portsGrid';
import type { GridCell, GridFilter, PortOverrides, TlsBadge } from '../../services/portsGrid';
import { loggingPatterns } from '../../services/loggingPatternService';
import { topologyIds, topologyLabels } from '../../services/portsMatrixService';
import { categoricalColor, mutedText } from '../../theme';
import { downloadFile } from '../../utils/csv';

const Toolbar = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall} ${variables.spacingMedium};
    align-items: flex-end;
    margin-bottom: ${variables.spacingSmall};

    > [data-control] {
        flex: 1 1 260px;
        max-width: 420px;
    }
`;

const Muted = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Caption = styled.p`
    margin: ${variables.spacingSmall} 0;
    min-height: 1.4em;
`;

const Legend = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall} ${variables.spacingSmall};
    align-items: center;
    margin: ${variables.spacingXSmall} 0;
    ${mixins.typography('smallBody')};

    > strong {
        margin-inline-end: ${variables.spacingXSmall};
    }
`;

const FlowType = styled.abbr`
    display: inline-block;
    padding: 0 4px;
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    font-family: ${variables.monoFontFamily};
    font-size: 11px;
    font-weight: ${variables.fontWeightSemiBold};
    text-decoration: none;
    cursor: help;
`;

const Tls = styled.span`
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 0 4px;
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    font-size: 11px;
    white-space: nowrap;

    &[data-status='on'] {
        border-color: ${variables.statusColorNormal};
    }
    &[data-status='cloud-only'] {
        border-style: dashed;
    }
`;

const Swatch = styled.span`
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 2px;
    background: var(--group-color);
`;

/** Each group's colour, as a custom property on anything marked with the group. */
const groupColors = css`
    ${gridGroups.map(
        (_group, i) => css`
            [data-group='${i}'] {
                --group-color: ${categoricalColor(i)};
            }
        `
    )}
`;

const GroupButtons = styled.div`
    display: contents;
    ${groupColors};
`;

const Scroll = styled.div`
    overflow: auto;
    max-height: 75vh;
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};

    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 2px;
    }
`;

const HiddenCaption = styled.caption`
    ${mixins.screenReaderContent()};
`;

const GROUP_ROW = '30px';

const Matrix = styled.table`
    border-collapse: separate;
    border-spacing: 0;
    ${mixins.typography('smallBody')};
    ${groupColors};

    th,
    td {
        border-right: 1px solid ${variables.borderColorWeak};
        border-bottom: 1px solid ${variables.borderColorWeak};
        padding: 4px 6px;
        vertical-align: top;
        text-align: left;
    }
    thead th {
        position: sticky;
        top: 0;
        z-index: 2;
        background: ${variables.backgroundColorPage};
    }
    thead tr:first-child th {
        height: ${GROUP_ROW};
        box-sizing: border-box;
        white-space: nowrap;
        font-weight: ${variables.fontWeightSemiBold};
    }
    thead tr:nth-child(2) th {
        top: ${GROUP_ROW};
        min-width: 150px;
        max-width: 190px;
        border-top: 4px solid var(--group-color);
    }
    thead th.corner {
        left: 0;
        z-index: 3;
        vertical-align: bottom;
    }
    tbody th {
        position: sticky;
        left: 0;
        z-index: 1;
        min-width: 170px;
        max-width: 210px;
        background: ${variables.backgroundColorPage};
        border-left: 4px solid var(--group-color);
        font-weight: ${variables.fontWeightSemiBold};
    }
    th[data-highlighted='true'] {
        background-image: linear-gradient(${variables.interactiveColorOverlaySelected}, ${variables.interactiveColorOverlaySelected});
        box-shadow: inset 0 -3px 0 ${variables.interactiveColorPrimary};
    }
    td {
        min-width: 150px;
        max-width: 190px;
    }
    td.empty {
        color: ${mutedText};
        text-align: center;
    }
    td[data-highlighted='true'] {
        background: ${variables.interactiveColorOverlaySelected};
        box-shadow: inset 0 0 0 2px ${variables.interactiveColorPrimary};
    }
`;

const CellButton = styled.button`
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover .line {
        text-decoration: underline;
    }
    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 2px;
    }
    .badges {
        display: flex;
        flex-wrap: wrap;
        gap: 3px;
        margin-bottom: 2px;
    }
    .line {
        display: block;
    }
    .custom {
        display: inline-block;
        margin-top: 2px;
        padding: 0 4px;
        border-radius: ${variables.borderRadius};
        background: ${variables.interactiveColorOverlaySelected};
        font-size: 11px;
        font-weight: ${variables.fontWeightSemiBold};
    }
`;

const flowTypeLabel = new Map(flowTypes.map((t) => [t.type, t.label]));

function TlsBadges({ badges }: { badges: TlsBadge[] }): React.JSX.Element {
    return (
        <>
            {badges.map((badge) => (
                <Tls key={badge.status + badge.title} data-status={badge.status} title={badge.title}>
                    <Lock aria-hidden="true" />
                    TLS: {tlsStatus[badge.status].label}
                </Tls>
            ))}
        </>
    );
}

const CODE_FIELDS = new Set(['srcConfig', 'dstConfig', 'srcStanza', 'dstStanza']);

/** The cell dialog's fields (upstream PORTS_CELL_MODAL_BRIEF_FIELDS). */
const BRIEF_FIELDS: Array<[string, string]> = [
    ['dstPort', 'Port'],
    ['transport', 'Transport'],
    ['appProtocol', 'Application Protocol'],
    ['service', 'Service / Function'],
    ['purpose', 'Purpose'],
    ['tlsCapability', 'TLS Capability'],
    ['encryption', 'TLS Default'],
    ['requirement', 'Requirement'],
    ['srcConfig', 'Source Config File'],
    ['srcStanza', 'Source Stanza'],
    ['dstConfig', 'Destination Config File'],
    ['dstStanza', 'Destination Stanza'],
    ['firewallRule', 'Firewall Rule'],
];

function CellDialog({
    cell,
    overrides,
    showTls,
    returnFocus,
    onClose,
    onOpenFlow,
}: {
    cell: GridCell;
    overrides: PortOverrides;
    showTls: boolean;
    returnFocus: React.RefObject<HTMLElement | null>;
    onClose: () => void;
    onOpenFlow: (flowId: string) => void;
}): React.JSX.Element {
    const flow = flowForCell(cell);
    const src = gridComponents[cell.src].name;
    const dst = gridComponents[cell.dst].name;
    const badges = showTls ? tlsBadges.get(`${cell.src}|${cell.dst}`) || [] : [];
    const shown = flow ? displayFlow(flow, overrides) : null;
    const applied = flow ? portOverrideSummary(flow, overrides) : '';
    const defaultPort = flow?.dstPort.match(/\d+/)?.[0];
    return (
        <Modal open onRequestClose={onClose} returnFocus={returnFocus} style={{ width: '720px' }}>
            <Modal.Header title={`${src} → ${dst}`} subtitle={flow ? flow.id : `${cell.type} ${cell.lines.join(' / ')}`} />
            <Modal.Body>
                {applied && (
                    <Message type="info">
                        <P>
                            Showing your environment&apos;s ports ({applied}). Splunk&apos;s default stays in the flow schema table&apos;s
                            Default Destination Port column.
                        </P>
                    </Message>
                )}
                {shown ? (
                    <DefinitionList layout="auto" termWidth="200px">
                        {renderDefinitionRows(
                            BRIEF_FIELDS.filter(([field]) => shown[field]).map(([field, label]) => {
                                const value = shown[field];
                                const code = CODE_FIELDS.has(field) && value !== 'N/A' && !/^Not documented/.test(value);
                                return [label, code ? <code key={field}>{value}</code> : value] as [string, React.ReactNode];
                            })
                        )}
                    </DefinitionList>
                ) : (
                    <P>{displayCell(cell, overrides).lines.join(' / ')}</P>
                )}
                {badges.length > 0 && (
                    <>
                        <P>
                            <strong>TLS default</strong>
                        </P>
                        <ul>
                            {badges.map((badge) => (
                                <li key={badge.title}>{badge.title}</li>
                            ))}
                        </ul>
                    </>
                )}
            </Modal.Body>
            <Modal.Footer>
                {defaultPort && (
                    <InternalLink to={`/network-reference?view=ports&q=${defaultPort}`}>Find port {defaultPort} in the network reference →</InternalLink>
                )}
                {flow && <Button appearance="secondary" label="View in the flow schema table" onClick={() => onOpenFlow(flow.id)} />}
                <Button appearance="primary" label="Close" onClick={onClose} />
            </Modal.Footer>
        </Modal>
    );
}

const patternOptions = loggingPatterns.map((row) => ({ value: row['Pattern ID'], label: `${row['Pattern ID']} — ${row.Pattern}` }));

export interface PortsMatrixGridProps {
    filter: GridFilter;
    hideEmpty: boolean;
    showTls: boolean;
    overrides: PortOverrides;
    onFilterChange: (filter: GridFilter) => void;
    onHideEmptyChange: (hideEmpty: boolean) => void;
    onShowTlsChange: (showTls: boolean) => void;
    onOpenFlow: (flowId: string) => void;
}

/**
 * The expanded cross-matrix: every component as a source (row) and a
 * destination (column), each flow cell showing its type and ports. Filter by
 * a logging pattern, a validated topology, a component group or a name
 * search; overlay the TLS defaults; select a cell for its flow record; export
 * the visible matrix or firewall change-request rules.
 */
function PortsMatrixGrid({
    filter,
    hideEmpty,
    showTls,
    overrides,
    onFilterChange,
    onHideEmptyChange,
    onShowTlsChange,
    onOpenFlow,
}: PortsMatrixGridProps): React.JSX.Element {
    const state = useMemo(() => gridState(filter, hideEmpty), [filter, hideEmpty]);
    const [selected, setSelected] = useState<GridCell | null>(null);
    const [message, setMessage] = useState('');
    const triggerRef = useRef<HTMLElement | null>(null);
    const highlightedRows = new Set(state.highlightedRows);
    const highlightedColumns = new Set(state.highlightedColumns);
    const highlightedCells = new Set(state.highlightedCells.map(([s, d]) => `${s}|${d}`));

    // Column groups in view, for the group header row.
    const groupSpans = state.columns.reduce<Array<{ group: number; span: number }>>((spans, column) => {
        const { group } = gridComponents[column];
        const last = spans[spans.length - 1];
        if (last && last.group === group) last.span += 1;
        else spans.push({ group, span: 1 });
        return spans;
    }, []);

    const exportGrid = () => {
        downloadFile(GRID_CSV_FILE, gridCsv(state, overrides));
        setMessage(`Exported ${GRID_CSV_FILE}.`);
    };
    const exportFirewall = () => {
        const rules = firewallRulesCsv(filter, state, overrides);
        if (!rules) {
            setMessage('No flows to export.');
            return;
        }
        downloadFile(rules.fileName, rules.content);
        setMessage(`Exported ${rules.count} firewall rule${rules.count === 1 ? '' : 's'} to ${rules.fileName}.`);
    };

    return (
        <div>
            <Toolbar>
                <ControlGroup data-control label="Highlight a logging pattern" labelPosition="top">
                    <Select
                        filter
                        value={filter.kind === 'pattern' ? filter.id : ''}
                        onChange={(_e, data) => onFilterChange(data.value ? { kind: 'pattern', id: String(data.value) } : { kind: 'none' })}
                    >
                        <Select.Option label="(none selected)" value="" />
                        {patternOptions.map((o) => (
                            <Select.Option key={o.value} label={o.label} value={o.value} />
                        ))}
                    </Select>
                </ControlGroup>
                <ControlGroup data-control label="Highlight a validated architecture topology" labelPosition="top">
                    <Select
                        value={filter.kind === 'topology' ? filter.id : ''}
                        onChange={(_e, data) => onFilterChange(data.value ? { kind: 'topology', id: String(data.value) } : { kind: 'none' })}
                    >
                        <Select.Option label="(none selected)" value="" />
                        {topologyIds.map((id) => (
                            <Select.Option key={id} label={`${id} — ${topologyLabels[id]}`} value={id} />
                        ))}
                    </Select>
                </ControlGroup>
                <ControlGroup data-control label="Show only components matching" labelPosition="top" help="Comma-separated; what they connect to is shown too.">
                    <Text
                        value={filter.kind === 'search' ? filter.query : ''}
                        placeholder="e.g. AWS, HF, cloud…"
                        canClear
                        onChange={(_e, data) => onFilterChange(data.value ? { kind: 'search', query: data.value } : { kind: 'none' })}
                    />
                </ControlGroup>
            </Toolbar>
            <Toolbar>
                <Switch appearance="checkbox" selected={hideEmpty} onClick={() => onHideEmptyChange(!hideEmpty)}>
                    Hide fully-empty rows/columns
                </Switch>
                <Switch appearance="checkbox" selected={showTls} onClick={() => onShowTlsChange(!showTls)}>
                    Show TLS defaults
                </Switch>
                <Button appearance="secondary" label="Clear filters" onClick={() => onFilterChange({ kind: 'none' })} />
                <Button appearance="secondary" label="Export visible CSV" onClick={exportGrid} />
                <Button appearance="primary" label="Export firewall rules" onClick={exportFirewall} aria-describedby="portsFirewallHint" />
                <Muted id="portsFirewallHint">
                    The selected pattern&apos;s or topology&apos;s flows; with nothing selected, every flow in view.
                </Muted>
                <Muted role="status">{message}</Muted>
            </Toolbar>
            <Caption aria-live="polite">{state.caption}</Caption>
            <P>
                <strong>{state.stats[0]}</strong> components shown · <strong>{state.stats[1]}</strong> flows shown
            </P>
            <Legend>
                <strong>Flow types:</strong>
                {flowTypes.map((t) => (
                    <span key={t.type}>
                        <FlowType title={t.label}>{t.type}</FlowType> {t.label}
                    </span>
                ))}
            </Legend>
            <Legend role="group" aria-label="Component groups">
                <strong>Groups (select one to isolate it):</strong>
                <GroupButtons>
                    {gridGroups.map((group, i) => (
                        <Button
                            key={group}
                            appearance="subtle"
                            data-group={i}
                            aria-pressed={filter.kind === 'group' && filter.group === group}
                            onClick={() => onFilterChange({ kind: 'group', group })}
                        >
                            <Swatch aria-hidden="true" /> {group}
                        </Button>
                    ))}
                </GroupButtons>
            </Legend>
            {showTls && (
                <>
                    <Legend>
                        <strong>TLS defaults:</strong>
                        {tlsLegend.items.map((item) => (
                            <span key={item.status}>
                                <TlsBadges badges={[{ status: item.status, title: tlsStatus[item.status].statusText }]} /> {item.description}
                            </span>
                        ))}
                    </Legend>
                    <P>
                        <Muted>{tlsLegend.note}</Muted>
                    </P>
                </>
            )}
            <Scroll role="region" aria-label="Component-to-component ports matrix" tabIndex={0}>
                <Matrix>
                    <HiddenCaption>
                        Ports from each source component (rows) to each destination component (columns). Select a flow for its full record.
                    </HiddenCaption>
                    <colgroup>
                        <col />
                    </colgroup>
                    {groupSpans.map(({ group, span }) => (
                        <colgroup key={group} span={span} />
                    ))}
                    <thead>
                        <tr>
                            <th scope="col" rowSpan={2} className="corner">
                                Source ↓ / Destination →
                            </th>
                            {groupSpans.map(({ group, span }) => (
                                <th key={group} scope="colgroup" colSpan={span} data-group={group}>
                                    <Swatch aria-hidden="true" /> {gridGroups[group]}
                                </th>
                            ))}
                        </tr>
                        <tr>
                            {state.columns.map((column) => (
                                <th key={column} scope="col" data-group={gridComponents[column].group} data-highlighted={highlightedColumns.has(column)}>
                                    {gridComponents[column].name}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {state.rows.map((row) => (
                            <tr key={row}>
                                <th scope="row" data-group={gridComponents[row].group} data-highlighted={highlightedRows.has(row)}>
                                    {gridComponents[row].name}
                                </th>
                                {state.columns.map((column) => {
                                    const cell = cellAt(row, column);
                                    if (!cell) {
                                        return (
                                            <td key={column} className="empty">
                                                —
                                            </td>
                                        );
                                    }
                                    const key = `${row}|${column}`;
                                    const shown = displayCell(cell, overrides);
                                    const highlighted = highlightedCells.has(key);
                                    return (
                                        <td key={column} data-highlighted={highlighted}>
                                            <CellButton
                                                type="button"
                                                title={shown.overridden ? `Custom port applied (${shown.overridden})` : undefined}
                                                onClick={(event) => {
                                                    triggerRef.current = event.currentTarget;
                                                    setSelected(cell);
                                                }}
                                            >
                                                <span className="badges">
                                                    <FlowType title={flowTypeLabel.get(cell.type)}>{cell.type}</FlowType>
                                                    {showTls && <TlsBadges badges={tlsBadges.get(key) || []} />}
                                                </span>
                                                {shown.lines.map((line, i) => (
                                                    // eslint-disable-next-line react/no-array-index-key
                                                    <span key={i} className="line">
                                                        {line}
                                                    </span>
                                                ))}
                                                {shown.overridden && <span className="custom">Custom port: {shown.overridden}</span>}
                                                {highlighted && <ScreenReaderContent> (in the selection)</ScreenReaderContent>}
                                            </CellButton>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </Matrix>
            </Scroll>
            {selected && (
                <CellDialog
                    cell={selected}
                    overrides={overrides}
                    showTls={showTls}
                    returnFocus={triggerRef}
                    onClose={() => setSelected(null)}
                    onOpenFlow={(flowId) => {
                        setSelected(null);
                        onOpenFlow(flowId);
                    }}
                />
            )}
        </div>
    );
}

export default PortsMatrixGrid;
