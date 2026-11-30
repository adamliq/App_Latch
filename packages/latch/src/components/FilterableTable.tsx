import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Message from '@splunk/react-ui/Message';
import Modal from '@splunk/react-ui/Modal';
import P from '@splunk/react-ui/Paragraph';
import Paginator from '@splunk/react-ui/Paginator';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import { downloadFile, safeFileName, toCsv } from '../utils/csv';

export interface TableColumn<T> {
    key: string;
    label: string;
    /** Cell content; defaults to the text value. */
    render?: (row: T) => React.ReactNode;
    /** Text value used for CSV export, (by default) sorting and search. */
    value: (row: T) => string | number;
    /** Overrides `value` for sorting. */
    sortValue?: (row: T) => string | number;
    sortable?: boolean;
    width?: number;
}

export interface TableFilter<T> {
    key: string;
    label: string;
    /** One or more values the row has for this filter (multi-valued fields match any). */
    values: (row: T) => string | string[];
    /** Explicit option order; defaults to the sorted distinct values. */
    options?: string[];
    /** Display label for an option value (defaults to the value). */
    optionLabel?: (value: string) => string;
}

export type FilterState = Record<string, string>;

interface FilterableTableProps<T> {
    rows: T[];
    columns: TableColumn<T>[];
    caption: string;
    /** Plural noun for counts, e.g. "ports". */
    noun: string;
    filters?: TableFilter<T>[];
    /** Text searched by the search box; defaults to every column's value. */
    searchText?: (row: T) => string;
    searchPlaceholder?: string;
    pageSize?: number;
    /** Renders a detail dialog for a row; adds a column with a button that opens it. */
    detail?: {
        title: (row: T) => string;
        subtitle?: (row: T) => string;
        render: (row: T) => React.ReactNode;
        /** Button label (default "View details"); only offered for rows where `available` is true. */
        buttonLabel?: string;
        available?: (row: T) => boolean;
    };
    /** Enables an "Export CSV" button for the currently visible (filtered) rows. */
    exportFileName?: string;
    /** Columns written by the export (defaults to the table's columns). */
    exportColumns?: Array<{ label: string; value: (row: T) => string | number }>;
    /** Called with the rows that match the current search and filters, whenever they change. */
    onVisibleRowsChange?: (rows: T[]) => void;
    /** Initial filter values, e.g. from a deep link (uncontrolled use). */
    initialFilters?: FilterState;
    initialQuery?: string;
    /** Controlled filter values; use with onFiltersChange. */
    filterState?: FilterState;
    onFiltersChange?: (next: FilterState) => void;
}

const Toolbar = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    flex-wrap: wrap;
    align-items: flex-end;
    margin-bottom: ${variables.spacingMedium};

    > * {
        min-width: 200px;
    }
`;

const Summary = styled.div`
    display: flex;
    gap: ${variables.spacingMedium};
    align-items: center;
    flex-wrap: wrap;
    margin-bottom: ${variables.spacingSmall};
    ${mixins.typography('body')};
`;

const CellText = styled.span`
    white-space: pre-line;
`;

type SortDir = 'asc' | 'desc' | 'none';

function asArray(value: string | string[]): string[] {
    return (Array.isArray(value) ? value : [value]).map((v) => String(v ?? '').trim()).filter(Boolean);
}

function compareValues(a: string | number, b: string | number): number {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * A searchable, filterable, sortable, paginated SUIT table with an optional
 * detail dialog and CSV export, used by the app's reference-data pages.
 * Filters are faceted: each one offers (with counts) only the values present
 * among rows that match the search and the other active filters.
 */
function FilterableTable<T>({
    rows,
    columns,
    caption,
    noun,
    filters = [],
    searchText,
    searchPlaceholder,
    pageSize = 25,
    detail,
    exportFileName,
    exportColumns,
    onVisibleRowsChange,
    initialFilters = {},
    initialQuery = '',
    filterState,
    onFiltersChange,
}: FilterableTableProps<T>): React.JSX.Element {
    const [query, setQuery] = useState(initialQuery);
    const [internalFilters, setInternalFilters] = useState<FilterState>(initialFilters);
    const filterValues = filterState ?? internalFilters;
    const [sort, setSort] = useState<{ key: string; dir: SortDir }>({ key: '', dir: 'none' });
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<T | null>(null);
    const triggerRef = useRef<HTMLElement | null>(null);

    const setFilters = (next: FilterState) => {
        if (onFiltersChange) onFiltersChange(next);
        if (!filterState) setInternalFilters(next);
        setPage(1);
    };

    // Rows are keyed by their position in the source data, which is unique and
    // stable across filtering and sorting (source rows need not have unique fields).
    const rowIndex = useMemo(() => new Map(rows.map((row, index) => [row, index])), [rows]);

    const haystacks = useMemo(
        () =>
            new Map(
                rows.map((row) => [
                    row,
                    (searchText ? searchText(row) : columns.map((column) => column.value(row)).join(' ')).toLowerCase(),
                ])
            ),
        [rows, columns, searchText]
    );

    const searched = useMemo(() => {
        const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        if (terms.length === 0) return rows;
        return rows.filter((row) => {
            const haystack = haystacks.get(row) ?? '';
            return terms.every((term) => haystack.includes(term));
        });
    }, [rows, haystacks, query]);

    const matchesFilters = (row: T, except?: string) =>
        filters.every((filter) => {
            if (filter.key === except) return true;
            const wanted = filterValues[filter.key];
            return !wanted || asArray(filter.values(row)).includes(wanted);
        });

    const filterOptions = useMemo(
        () =>
            Object.fromEntries(
                filters.map((filter) => {
                    const counts = new Map<string, number>();
                    searched
                        .filter((row) => matchesFilters(row, filter.key))
                        .forEach((row) =>
                            new Set(asArray(filter.values(row))).forEach((value) =>
                                counts.set(value, (counts.get(value) ?? 0) + 1)
                            )
                        );
                    const selectedValue = filterValues[filter.key];
                    if (selectedValue && !counts.has(selectedValue)) counts.set(selectedValue, 0);
                    const values = filter.options
                        ? filter.options.filter((value) => counts.has(value))
                        : [...counts.keys()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
                    return [filter.key, values.map((value) => ({ value, count: counts.get(value) ?? 0 }))];
                })
            ),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [filters, searched, filterValues]
    );

    const filtered = useMemo(() => {
        const result = searched.filter((row) => matchesFilters(row));
        if (sort.dir === 'none' || !sort.key) return result;
        const column = columns.find((c) => c.key === sort.key);
        if (!column) return result;
        const direction = sort.dir === 'asc' ? 1 : -1;
        const sortValue = column.sortValue ?? column.value;
        return [...result].sort(
            (a, b) =>
                direction * compareValues(sortValue(a), sortValue(b)) ||
                (rowIndex.get(a) ?? 0) - (rowIndex.get(b) ?? 0)
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searched, filters, filterValues, sort, columns, rowIndex]);

    useEffect(() => {
        onVisibleRowsChange?.(filtered);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filtered]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const hasActiveFilters = query.trim() !== '' || Object.values(filterValues).some(Boolean);

    const exportCsv = () => {
        const written = exportColumns ?? columns;
        const csv = toCsv(
            written.map((column) => column.label),
            filtered.map((row) => written.map((column) => column.value(row)))
        );
        downloadFile(`${safeFileName(exportFileName ?? noun)}.csv`, csv);
    };

    return (
        <div>
            <Toolbar>
                <ControlGroup label={`Search ${noun}`} labelPosition="top" hideLabel>
                    <Text
                        placeholder={searchPlaceholder ?? `Search ${noun}`}
                        value={query}
                        onChange={(_event, data) => {
                            setQuery(data.value);
                            setPage(1);
                        }}
                        canClear
                    />
                </ControlGroup>
                {filters.map((filter) => {
                    const options = filterOptions[filter.key];
                    return (
                        <ControlGroup key={filter.key} label={filter.label} labelPosition="top">
                            <Select
                                value={filterValues[filter.key] ?? ''}
                                onChange={(_event, data) => setFilters({ ...filterValues, [filter.key]: String(data.value) })}
                                filter={options.length > 12}
                            >
                                <Select.Option label="All" value="" />
                                {options.map(({ value, count }) => (
                                    <Select.Option
                                        key={value}
                                        label={`${filter.optionLabel ? filter.optionLabel(value) : value} (${count})`}
                                        value={value}
                                    />
                                ))}
                            </Select>
                        </ControlGroup>
                    );
                })}
            </Toolbar>
            <Summary>
                <span role="status" aria-live="polite">
                    Showing {filtered.length.toLocaleString()} of {rows.length.toLocaleString()} {noun}
                </span>
                {hasActiveFilters && (
                    <Button
                        appearance="subtle"
                        label="Clear filters"
                        onClick={() => {
                            setQuery('');
                            setFilters({});
                        }}
                    />
                )}
                {exportFileName !== undefined && (
                    <Button appearance="secondary" label="Export CSV" onClick={exportCsv} disabled={filtered.length === 0} />
                )}
            </Summary>
            {filtered.length === 0 ? (
                <Message type="info">
                    <P>No {noun} match the current search and filters.</P>
                </Message>
            ) : (
                <>
                    <Table stripeRows headType="inline">
                        <Table.Caption side="bottom">
                            <ScreenReaderContent>{caption}</ScreenReaderContent>
                        </Table.Caption>
                        <Table.Head>
                            {columns.map((column) => (
                                <Table.HeadCell
                                    key={column.key}
                                    width={column.width}
                                    sortKey={column.sortable === false ? undefined : column.key}
                                    sortDir={sort.key === column.key ? sort.dir : 'none'}
                                    onSort={
                                        column.sortable === false
                                            ? undefined
                                            : (_event, data) => {
                                                setSort({
                                                    key: String(data.sortKey),
                                                    dir: sort.key === column.key && sort.dir === 'asc' ? 'desc' : 'asc',
                                                });
                                                setPage(1);
                                            }
                                    }
                                >
                                    {column.label}
                                </Table.HeadCell>
                            ))}
                            {detail && (
                                <Table.HeadCell>
                                    <ScreenReaderContent>Actions</ScreenReaderContent>
                                </Table.HeadCell>
                            )}
                        </Table.Head>
                        <Table.Body>
                            {pageRows.map((row) => (
                                <Table.Row key={rowIndex.get(row)}>
                                    {columns.map((column) => (
                                        <Table.Cell key={column.key}>
                                            {column.render ? column.render(row) : <CellText>{column.value(row)}</CellText>}
                                        </Table.Cell>
                                    ))}
                                    {detail && (
                                        <Table.Cell>
                                            {(!detail.available || detail.available(row)) && (
                                                <Button
                                                    appearance="subtle"
                                                    label={detail.buttonLabel ?? 'View details'}
                                                    aria-label={`${detail.buttonLabel ?? 'View details'}: ${detail.title(row)}`}
                                                    onClick={(event) => {
                                                        triggerRef.current = event.currentTarget;
                                                        setSelected(row);
                                                    }}
                                                />
                                            )}
                                        </Table.Cell>
                                    )}
                                </Table.Row>
                            ))}
                        </Table.Body>
                    </Table>
                    {totalPages > 1 && (
                        <Paginator
                            current={currentPage}
                            totalPages={totalPages}
                            onChange={(_event, data) => setPage(data.page)}
                        />
                    )}
                </>
            )}
            {detail && selected && (
                <Modal open onRequestClose={() => setSelected(null)} returnFocus={triggerRef} style={{ width: '760px' }}>
                    <Modal.Header title={detail.title(selected)} subtitle={detail.subtitle?.(selected)} />
                    <Modal.Body>{detail.render(selected)}</Modal.Body>
                </Modal>
            )}
        </div>
    );
}

export default FilterableTable;
