import React, { useRef, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import Heading from '@splunk/react-ui/Heading';
import Modal from '@splunk/react-ui/Modal';
import P from '@splunk/react-ui/Paragraph';
import ScreenReaderContent from '@splunk/react-ui/ScreenReaderContent';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import Text from '@splunk/react-ui/Text';
import { mixins, variables } from '@splunk/themes';

import { ROUTE_KEYS, TRACKER_STATES, defaultState, importTracker, journeyRoutes, stepName, trackedProgress, trackerCsv } from '../../services/journey';
import type { RouteKey, TrackedItem } from '../../services/journey';
import { mutedText } from '../../theme';
import { downloadFile } from '../../utils/csv';

export interface TrackerForm {
    name: string;
    route: RouteKey;
    step: string;
    state: string;
    notes: string;
}

export const emptyForm = (route: RouteKey = 'onboarding'): TrackerForm => {
    const step = journeyRoutes[route].items[0].id;
    return { name: '', route, step, state: defaultState(route, step), notes: '' };
};

const Panel = styled.section`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    margin: ${variables.spacingSmall} 0 ${variables.spacingMedium};
`;

const Form = styled.form`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: ${variables.spacingSmall} ${variables.spacingMedium};
    align-items: end;
    margin-bottom: ${variables.spacingMedium};
`;

const Row = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    align-items: center;
    margin-top: ${variables.spacingSmall};
`;

const Muted = styled.span`
    display: block;
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

export const StateChip = styled.span`
    display: inline-block;
    padding: 0 6px;
    border: 1px solid ${variables.borderColor};
    border-radius: 999px;
    ${mixins.typography('smallBody', { weight: 'semiBold' })};
    letter-spacing: 0.04em;
`;

/** "✓ 3/6": standard-tier checklist progress at the item's gate. */
export function ProgressChip({ item }: { item: TrackedItem }): React.JSX.Element | null {
    const p = trackedProgress(item);
    if (!p) return null;
    return (
        <Muted as="span" title={`Go / no-go checklist at ${p.gate.name}`} style={{ display: 'inline', marginInlineStart: 6 }}>
            <span aria-hidden="true">✓ </span>
            {p.done}/{p.total}
            <ScreenReaderContent> of the go / no-go checklist done</ScreenReaderContent>
        </Muted>
    );
}

export interface JourneyTrackerPanelProps {
    tracker: TrackedItem[];
    form: TrackerForm;
    editing: string;
    nameRef: React.RefObject<HTMLInputElement>;
    onForm: (form: TrackerForm) => void;
    onEditing: (id: string) => void;
    onChange: (tracker: TrackedItem[], message: string) => void;
    onSay: (message: string) => void;
    onShow: (item: TrackedItem) => void;
    onEdit: (item: TrackedItem) => void;
    newId: () => string;
    today: () => string;
}

/**
 * Track log sources and detections along their journey: where each is, its
 * lifecycle state and notes, kept in this browser, with CSV export/import.
 */
function JourneyTrackerPanel({
    tracker,
    form,
    editing,
    nameRef,
    onForm,
    onEditing,
    onChange,
    onSay,
    onShow,
    onEdit,
    newId,
    today,
}: JourneyTrackerPanelProps): React.JSX.Element {
    const fileRef = useRef<HTMLInputElement>(null);
    const clearRef = useRef<HTMLElement | null>(null);
    const [confirming, setConfirming] = useState(false);
    const route = journeyRoutes[form.route];
    const rows = [...tracker].sort((a, b) => a.name.localeCompare(b.name));

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        const name = form.name.trim();
        if (!name) {
            onSay('Enter a name.');
            nameRef.current?.focus();
            return;
        }
        const entry = { name: name.slice(0, 120), route: form.route, step: form.step, state: form.state, notes: form.notes.trim().slice(0, 500), updated: today() };
        if (editing) {
            onChange(
                tracker.map((t) => (t.id === editing ? { ...t, ...entry } : t)),
                `Saved ${entry.name}.`
            );
            onEditing('');
        } else {
            onChange([...tracker, { id: newId(), ...entry, checks: {} }], `Added ${entry.name} at ${stepName(entry.route, entry.step)}.`);
        }
        onForm({ ...form, name: '', notes: '' });
    };

    const importFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = () => {
            const { items, skipped } = importTracker(String(reader.result ?? ''), newId, today);
            onChange(
                [...tracker, ...items],
                `Imported ${items.length} item${items.length === 1 ? '' : 's'}${skipped ? `; skipped ${skipped} row${skipped === 1 ? '' : 's'} with an unknown route or step` : ''}.`
            );
        };
        reader.onerror = () => onSay('Import failed: could not read the file.');
        reader.readAsText(file);
    };

    return (
        <Panel aria-labelledby="journeyTrackerTitle">
            <Heading level={4} id="journeyTrackerTitle">
                Track log sources and detections
            </Heading>
            <P>
                Record where each item is on its journey and its lifecycle state; tracked items show as a count on the map. Saved only in this
                browser: nothing is sent anywhere. Export a CSV to back up or share.
            </P>
            <Form onSubmit={submit}>
                <ControlGroup label="Name" labelPosition="top">
                    <Text
                        value={form.name}
                        placeholder="e.g. Okta system log"
                        inputRef={nameRef}
                        onChange={(_e, data) => onForm({ ...form, name: data.value })}
                    />
                </ControlGroup>
                <ControlGroup label="Route" labelPosition="top">
                    <Select
                        value={form.route}
                        onChange={(_e, data) => {
                            const next = data.value === 'detection' ? 'detection' : 'onboarding';
                            onForm({ ...emptyForm(next), name: form.name, notes: form.notes });
                        }}
                    >
                        {ROUTE_KEYS.map((key) => (
                            <Select.Option key={key} label={journeyRoutes[key].label} value={key} />
                        ))}
                    </Select>
                </ControlGroup>
                <ControlGroup label="Step" labelPosition="top">
                    <Select
                        filter
                        value={form.step}
                        onChange={(_e, data) => onForm({ ...form, step: String(data.value), state: defaultState(form.route, String(data.value)) })}
                    >
                        {route.items.map((i) => (
                            <Select.Option key={i.id} label={`${i.type === 'gate' ? '◆ ' : ''}${i.name}`} value={i.id} />
                        ))}
                    </Select>
                </ControlGroup>
                <ControlGroup label="State" labelPosition="top">
                    <Select value={form.state} onChange={(_e, data) => onForm({ ...form, state: String(data.value) })}>
                        {TRACKER_STATES[form.route].map((state) => (
                            <Select.Option key={state} label={state} value={state} />
                        ))}
                    </Select>
                </ControlGroup>
                <ControlGroup label="Notes" labelPosition="top">
                    <Text value={form.notes} placeholder="Optional: owner, ticket, blocker" onChange={(_e, data) => onForm({ ...form, notes: data.value })} />
                </ControlGroup>
                <Row>
                    <Button type="submit" appearance="primary" label={editing ? 'Save changes' : 'Add'} />
                    {editing && (
                        <Button
                            appearance="secondary"
                            label="Cancel"
                            onClick={() => {
                                onEditing('');
                                onForm(emptyForm(form.route));
                            }}
                        />
                    )}
                </Row>
            </Form>
            {rows.length ? (
                <Table stripeRows>
                    <Table.Head>
                        <Table.HeadCell>Name</Table.HeadCell>
                        <Table.HeadCell>Route</Table.HeadCell>
                        <Table.HeadCell>Step</Table.HeadCell>
                        <Table.HeadCell>State</Table.HeadCell>
                        <Table.HeadCell>Updated</Table.HeadCell>
                        <Table.HeadCell>Actions</Table.HeadCell>
                    </Table.Head>
                    <Table.Body>
                        {rows.map((t) => (
                            <Table.Row key={t.id}>
                                <Table.Cell>
                                    <strong>{t.name}</strong>
                                    {t.notes && <Muted>{t.notes}</Muted>}
                                </Table.Cell>
                                <Table.Cell>{journeyRoutes[t.route].label}</Table.Cell>
                                <Table.Cell>{stepName(t.route, t.step)}</Table.Cell>
                                <Table.Cell>
                                    <StateChip>{t.state}</StateChip>
                                    <ProgressChip item={t} />
                                </Table.Cell>
                                <Table.Cell>{t.updated}</Table.Cell>
                                <Table.Cell>
                                    <Button appearance="subtle" label="Show on map" onClick={() => onShow(t)} />
                                    <Button appearance="subtle" label="Edit" aria-label={`Edit ${t.name}`} onClick={() => onEdit(t)} />
                                    <Button
                                        appearance="subtle"
                                        label="Remove"
                                        aria-label={`Remove ${t.name}`}
                                        onClick={() =>
                                            onChange(
                                                tracker.filter((x) => x.id !== t.id),
                                                `Removed ${t.name}.`
                                            )
                                        }
                                    />
                                </Table.Cell>
                            </Table.Row>
                        ))}
                    </Table.Body>
                </Table>
            ) : (
                <P>Nothing tracked yet. Add a log source or detection above.</P>
            )}
            <Row>
                <Button
                    appearance="secondary"
                    label="Export CSV"
                    onClick={() => {
                        downloadFile('latch-journey-tracker.csv', trackerCsv(tracker));
                        onSay(`Exported ${tracker.length} item${tracker.length === 1 ? '' : 's'}.`);
                    }}
                />
                <Button appearance="secondary" label="Import CSV" onClick={() => fileRef.current?.click()} />
                <input
                    ref={fileRef}
                    type="file"
                    accept=".csv,text/csv"
                    hidden
                    aria-hidden="true"
                    tabIndex={-1}
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) importFile(file);
                        // eslint-disable-next-line no-param-reassign
                        event.target.value = '';
                    }}
                />
                <Button
                    appearance="secondary"
                    label="Clear all"
                    disabled={!tracker.length}
                    onClick={(event) => {
                        clearRef.current = event.currentTarget;
                        setConfirming(true);
                    }}
                />
            </Row>
            {confirming && (
                <Modal open onRequestClose={() => setConfirming(false)} returnFocus={clearRef} style={{ width: '480px' }}>
                    <Modal.Header title="Clear the tracker?" />
                    <Modal.Body>
                        <P>
                            Remove all {tracker.length} tracked item{tracker.length === 1 ? '' : 's'} from this browser?
                        </P>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button appearance="secondary" label="Cancel" onClick={() => setConfirming(false)} />
                        <Button
                            appearance="primary"
                            label="Remove all"
                            onClick={() => {
                                setConfirming(false);
                                onChange([], 'Cleared.');
                            }}
                        />
                    </Modal.Footer>
                </Modal>
            )}
        </Panel>
    );
}

export default JourneyTrackerPanel;
