import React, { useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import Modal from '@splunk/react-ui/Modal';
import P from '@splunk/react-ui/Paragraph';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import { mixins, variables } from '@splunk/themes';

import { IDENTITY_GROUP, groupCounts, importTrackerCsv, newTrackerRow, restoreCollapsed, restoreRows, trackerCsv } from '../../services/coverageTracker';
import type { TrackerColumns, TrackerRow } from '../../services/coverageTracker';
import { mutedText } from '../../theme';
import { downloadFile } from '../../utils/csv';
import { useStoredState } from '../../utils/storage';

export interface TrackerGroup {
    tag: string;
    /** Each input's column key ("Input [tag]"), label and tooltip. */
    inputs: Array<{ key: string; label: string; tooltip: string }>;
}

export interface CoverageTrackerProps {
    vendor: string;
    /** e.g. "Microsoft cloud", for labels. */
    name: string;
    identity: string[];
    groups: TrackerGroup[];
    fileName: string;
}

const Toolbar = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    align-items: center;
    margin-bottom: ${variables.spacingSmall};
`;

const Status = styled.span`
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const Scroll = styled.div`
    overflow: auto;
    max-height: 70vh;
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};

    &:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 2px;
    }
`;

const Grid = styled.table`
    border-collapse: separate;
    border-spacing: 0;
    ${mixins.typography('smallBody')};

    caption {
        ${mixins.screenReaderContent()};
    }
    th,
    td {
        border-right: 1px solid ${variables.borderColorWeak};
        border-bottom: 1px solid ${variables.borderColorWeak};
        padding: 4px 6px;
        text-align: left;
        vertical-align: middle;
        white-space: nowrap;
    }
    thead th {
        position: sticky;
        z-index: 1;
        background: ${variables.backgroundColorPage};
        font-weight: ${variables.fontWeightSemiBold};
    }
    thead tr:first-child th {
        top: 0;
        height: 30px;
        box-sizing: border-box;
    }
    thead tr:nth-child(2) th {
        top: 30px;
    }
    td.empty {
        white-space: normal;
        color: ${mutedText};
    }
    input,
    select {
        font: inherit;
        color: ${variables.contentColorDefault};
        background: ${variables.backgroundColor};
        border: 1px solid ${variables.borderColor};
        border-radius: ${variables.borderRadius};
        padding: 2px 4px;
    }
    input {
        width: 160px;
    }
    select[data-value='Y'] {
        border-color: ${variables.statusColorNormal};
        font-weight: ${variables.fontWeightSemiBold};
    }
    select[data-value='N'] {
        border-style: dashed;
    }
    input:focus-visible,
    select:focus-visible,
    button:focus-visible {
        outline: 2px solid ${variables.focusColor};
        outline-offset: 1px;
    }
`;

/** A plain button that fills a header or cell (group toggles, collapsed summaries, row removal). */
const CellButton = styled.button`
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: inherit;
    cursor: pointer;
    text-align: left;

    &:hover {
        text-decoration: underline;
    }
`;

const Note = styled.p`
    margin-top: ${variables.spacingSmall};
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

type Pending = { kind: 'import'; rows: TrackerRow[]; status: string } | { kind: 'clear' };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const readText = (file: File) =>
    new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
    });

/**
 * An editable coverage tracker: a row per tenant, account or device and a
 * Y / N column per input, grouped by add-on (groups collapse to a Y/N count),
 * kept in this browser, with CSV import and export.
 */
function CoverageTracker({ vendor, name, identity, groups, fileName }: CoverageTrackerProps): React.JSX.Element {
    const columns: TrackerColumns = useMemo(() => ({ identity, inputs: groups.flatMap((g) => g.inputs.map((i) => i.key)) }), [identity, groups]);
    const collapsible = identity.length > 1;
    const tags = useMemo(() => [...(collapsible ? [IDENTITY_GROUP] : []), ...groups.map((g) => g.tag)], [collapsible, groups]);
    const [storedRows, setStoredRows] = useStoredState<unknown>(`latch.coverage.${vendor}.rows.v1`, null);
    const [storedCollapsed, setStoredCollapsed] = useStoredState<unknown>(`latch.coverage.${vendor}.collapsed.v1`, null);
    const rows = useMemo(() => restoreRows(storedRows, columns), [storedRows, columns]);
    const collapsed = new Set(restoreCollapsed(storedCollapsed, tags));
    const [message, setMessage] = useState('');
    const [pending, setPending] = useState<Pending | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const importRef = useRef<HTMLElement | null>(null);
    const clearRef = useRef<HTMLElement | null>(null);

    const setRows = (next: TrackerRow[], note = '') => {
        setStoredRows(next);
        setMessage(note);
    };
    const toggle = (tag: string) => setStoredCollapsed([...tags.filter((t) => (t === tag ? !collapsed.has(t) : collapsed.has(t)))]);
    const setValue = (index: number, column: string, value: string) => setRows(rows.map((row, i) => (i === index ? { ...row, [column]: value } : row)));

    const readFile = (file: File) => {
        readText(file)
            .then((text) => {
                const result = importTrackerCsv(text, columns);
                if (!result.ok) setMessage(result.status);
                else if (rows.length) setPending({ kind: 'import', rows: result.rows, status: result.status });
                else setRows(result.rows, result.status);
            })
            .catch(() => setMessage('Import failed: could not read file.'));
    };

    const identityCollapsed = collapsible && collapsed.has(IDENTITY_GROUP);
    const status = message || plural(rows.length, 'row');
    const totalColumns = (identityCollapsed ? 1 : identity.length) + groups.reduce((n, g) => n + (collapsed.has(g.tag) ? 1 : g.inputs.length), 0) + 1;

    return (
        <div>
            <Toolbar>
                <Button
                    appearance="secondary"
                    label="+ Add row"
                    onClick={() => setRows([...rows, newTrackerRow(columns)], `Added row ${rows.length + 1}.`)}
                />
                <Button
                    appearance="secondary"
                    label="Import CSV"
                    onClick={(event) => {
                        importRef.current = event.currentTarget;
                        fileRef.current?.click();
                    }}
                />
                <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,text/csv"
                    hidden
                    aria-hidden="true"
                    tabIndex={-1}
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) readFile(file);
                        // Allows choosing the same file again.
                        // eslint-disable-next-line no-param-reassign
                        event.target.value = '';
                    }}
                />
                <Button
                    appearance="primary"
                    label="Export CSV"
                    onClick={() => {
                        downloadFile(fileName, trackerCsv(rows, columns));
                        setMessage(`Exported ${fileName}.`);
                    }}
                />
                <Button
                    appearance="secondary"
                    label="Clear all rows"
                    disabled={!rows.length}
                    onClick={(event) => {
                        clearRef.current = event.currentTarget;
                        setPending({ kind: 'clear' });
                    }}
                />
                <Status role="status">{status}</Status>
            </Toolbar>
            <Scroll role="region" aria-label={`${name} coverage tracker`} tabIndex={0}>
                <Grid>
                    <caption>
                        {name} coverage: one row per {identity[0]}, with a Y or N per input. Collapsed add-ons show their Y and N counts.
                    </caption>
                    <thead>
                        <tr>
                            {collapsible ? (
                                <th scope="colgroup" colSpan={identityCollapsed ? 1 : identity.length}>
                                    <CellButton type="button" aria-expanded={!identityCollapsed} onClick={() => toggle(IDENTITY_GROUP)}>
                                        {identityCollapsed ? `▸ Tenant / Subscription (${identity.length})` : '▾ Tenant / Subscription'}
                                    </CellButton>
                                </th>
                            ) : (
                                <th scope="col" rowSpan={2}>
                                    {identity[0]}
                                </th>
                            )}
                            {groups.map((g) => (
                                <th key={g.tag} scope="colgroup" colSpan={collapsed.has(g.tag) ? 1 : g.inputs.length}>
                                    <CellButton type="button" aria-expanded={!collapsed.has(g.tag)} onClick={() => toggle(g.tag)}>
                                        {collapsed.has(g.tag) ? `▸ [${g.tag}] (${g.inputs.length})` : `▾ [${g.tag}]`}
                                    </CellButton>
                                </th>
                            ))}
                            <th scope="col" rowSpan={2}>
                                <ScreenReaderContent>Remove</ScreenReaderContent>
                            </th>
                        </tr>
                        <tr>
                            {collapsible &&
                                (identityCollapsed ? (
                                    <th scope="col">Tenant / Subscription</th>
                                ) : (
                                    identity.map((column) => (
                                        <th key={column} scope="col">
                                            {column}
                                        </th>
                                    ))
                                ))}
                            {groups.map((g) =>
                                collapsed.has(g.tag) ? (
                                    <th key={g.tag} scope="col">
                                        Y · N
                                    </th>
                                ) : (
                                    g.inputs.map((input) => (
                                        <th key={input.key} scope="col" title={input.tooltip}>
                                            {input.label}
                                        </th>
                                    ))
                                )
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.length === 0 && (
                            <tr>
                                <td className="empty" colSpan={totalColumns}>
                                    No rows yet. Use “+ Add row” or Import CSV to get started.
                                </td>
                            </tr>
                        )}
                        {rows.map((row, index) => {
                            const rowLabel = `row ${index + 1}`;
                            const identityCells = identityCollapsed ? (
                                <td>
                                    <CellButton
                                        type="button"
                                        onClick={() => toggle(IDENTITY_GROUP)}
                                        aria-label={`Expand Tenant / Subscription for ${rowLabel}: ${identity.filter((c) => row[c]).length} of ${identity.length} fields filled`}
                                    >
                                        {row['Tenant Name'] || row['Tenant ID'] || row['Subscription Name'] || row['Subscription ID'] || '—'}
                                    </CellButton>
                                </td>
                            ) : (
                                identity.map((column) => (
                                    <td key={column}>
                                        <input
                                            type="text"
                                            value={row[column] || ''}
                                            placeholder={column}
                                            aria-label={`${column}, ${rowLabel}`}
                                            onChange={(event) => setValue(index, column, event.target.value)}
                                        />
                                    </td>
                                ))
                            );
                            return (
                                // eslint-disable-next-line react/no-array-index-key
                                <tr key={index}>
                                    {identityCells}
                                    {groups.map((g) => {
                                        const keys = g.inputs.map((i) => i.key);
                                        if (collapsed.has(g.tag)) {
                                            const counts = groupCounts(row, keys);
                                            return (
                                                <td key={g.tag}>
                                                    <CellButton
                                                        type="button"
                                                        onClick={() => toggle(g.tag)}
                                                        aria-label={`Expand ${g.tag} for ${rowLabel}: ${counts.yes} Y, ${counts.no} N, ${counts.unset} unset of ${keys.length}`}
                                                    >
                                                        {counts.yes || counts.no ? `${counts.yes}Y · ${counts.no}N` : '—'}
                                                    </CellButton>
                                                </td>
                                            );
                                        }
                                        return g.inputs.map((input) => {
                                            const value = row[input.key] === 'Y' || row[input.key] === 'N' ? row[input.key] : '';
                                            return (
                                                <td key={input.key}>
                                                    <select
                                                        value={value}
                                                        data-value={value}
                                                        aria-label={`${input.label} [${g.tag}], ${rowLabel}`}
                                                        onChange={(event) => setValue(index, input.key, event.target.value)}
                                                    >
                                                        <option value="">--</option>
                                                        <option value="Y">Y</option>
                                                        <option value="N">N</option>
                                                    </select>
                                                </td>
                                            );
                                        });
                                    })}
                                    <td>
                                        <CellButton
                                            type="button"
                                            aria-label={`Remove ${rowLabel}`}
                                            title="Remove row"
                                            onClick={() => setRows(rows.filter((_r, i) => i !== index), `Removed ${rowLabel}.`)}
                                        >
                                            ×
                                        </CellButton>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </Grid>
            </Scroll>
            {pending && (
                <Modal
                    open
                    onRequestClose={() => setPending(null)}
                    returnFocus={pending.kind === 'import' ? importRef : clearRef}
                    style={{ width: '480px' }}
                >
                    <Modal.Header title={pending.kind === 'import' ? 'Replace the tracker rows?' : 'Clear all rows?'} />
                    <Modal.Body>
                        <P>
                            {pending.kind === 'import'
                                ? `This will replace the current ${plural(rows.length, 'row')} with the imported file.`
                                : `Remove all ${plural(rows.length, 'row')}? This cannot be undone.`}
                        </P>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button appearance="secondary" label="Cancel" onClick={() => setPending(null)} />
                        <Button
                            appearance="primary"
                            label={pending.kind === 'import' ? 'Replace rows' : 'Remove all rows'}
                            onClick={() => {
                                if (pending.kind === 'import') setRows(pending.rows, pending.status);
                                else setRows([], 'Removed all rows.');
                                setPending(null);
                            }}
                        />
                    </Modal.Footer>
                </Modal>
            )}
        </div>
    );
}

export { Note as TrackerNote };
export default CoverageTracker;
