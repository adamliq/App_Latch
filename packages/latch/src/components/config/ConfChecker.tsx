import React, { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import P from '@splunk/react-ui/Paragraph';
import Select from '@splunk/react-ui/Select';
import Table from '@splunk/react-ui/Table';
import TextArea from '@splunk/react-ui/TextArea';
import { mixins, variables } from '@splunk/themes';

import { InternalLink } from '../RichContent';
import { StatusBadge } from '../StatusDisplay';
import { confArticleForFile, confCheck, confDetectFile, confParseText, confSpecFiles } from '../../services/confCheckService';
import { findSettingEntry, loadConfigSettingIndex } from '../../services/configSettingService';
import type { ConfigSettingEntry } from '../../services/configSettingService';
import { mutedText } from '../../theme';

export interface ConfCheckerState {
    text: string;
    file: string;
    /** The text and file last checked (results are shown for these until checked again). */
    checked: { text: string; file: string } | null;
}

export const EMPTY_CHECKER: ConfCheckerState = { text: '', file: '', checked: null };

const Controls = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    align-items: flex-end;
    margin-bottom: ${variables.spacingSmall};

    > :first-child {
        min-width: 260px;
    }
`;

const Mono = styled.div`
    textarea {
        font-family: ${variables.monoFontFamily};
    }
`;

const Summary = styled.p`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    align-items: center;
    ${mixins.typography('body')};
`;

const Chips = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    margin-top: ${variables.spacingXSmall};
    ${mixins.typography('smallBody')};
    color: ${mutedText};
`;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function SuggestionLink({ slug, name, index }: { slug: string; name: string; index: ConfigSettingEntry[] | null }): React.JSX.Element {
    const entry = index ? findSettingEntry(index, slug, name) : undefined;
    return (
        <InternalLink to={`/reference/${slug}`} section={entry?.section || undefined}>
            <code>{name}</code>
        </InternalLink>
    );
}

/**
 * Checks a pasted .conf file's stanza and setting names against the Splunk
 * spec: unknown names (with the nearest valid one), settings in the wrong
 * stanza, wrong case, duplicates, and deprecated or removed settings.
 */
function ConfChecker({ value, onChange }: { value: ConfCheckerState; onChange: (next: ConfCheckerState) => void }): React.JSX.Element {
    const [settingIndex, setSettingIndex] = useState<ConfigSettingEntry[] | null>(null);

    const outcome = useMemo(() => {
        if (!value.checked) return null;
        const entries = confParseText(value.checked.text);
        if (!entries.length) return { kind: 'empty' as const };
        const file = value.checked.file || confDetectFile(entries);
        if (!file) return { kind: 'unknown' as const };
        const findings = confCheck(file, entries).sort((a, b) => a.line - b.line);
        return {
            kind: 'checked' as const,
            file,
            detected: !value.checked.file,
            settings: entries.filter((e) => e.type === 'setting').length,
            stanzas: entries.filter((e) => e.type === 'stanza').length,
            findings,
        };
    }, [value.checked]);

    // Suggestion links point at the setting's own section once the setting index has loaded.
    const hasSuggestions = outcome?.kind === 'checked' && outcome.findings.some((f) => f.suggestions.length);
    useEffect(() => {
        if (!hasSuggestions || settingIndex) return undefined;
        let cancelled = false;
        loadConfigSettingIndex()
            .then((index) => {
                if (!cancelled) setSettingIndex(index);
            })
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [hasSuggestions, settingIndex]);

    return (
        <div>
            <P>
                Paste a <code>.conf</code> file to check its stanza and setting names against the Splunk Enterprise
                10.4.2 spec: settings Splunk doesn&apos;t recognise (with the nearest valid name), settings in the wrong
                stanza, and settings the spec marks deprecated or removed. Names Splunk&apos;s own shipped default files
                use are accepted even where the spec leaves them out. It checks names and placement, not values. It runs
                entirely in your browser: nothing you paste is saved or sent anywhere, but remove secrets from the file
                first anyway.
            </P>
            <Controls>
                <ControlGroup label="File" labelPosition="top">
                    <Select value={value.file} onChange={(_e, data) => onChange({ ...value, file: String(data.value) })} filter>
                        <Select.Option label="Detect automatically" value="" />
                        {confSpecFiles.map((file) => (
                            <Select.Option key={file} label={file} value={file} />
                        ))}
                    </Select>
                </ControlGroup>
                <Button appearance="primary" label="Check" onClick={() => onChange({ ...value, checked: { text: value.text, file: value.file } })} />
                <Button appearance="secondary" label="Clear" onClick={() => onChange(EMPTY_CHECKER)} />
            </Controls>
            <Mono>
                <ControlGroup label="Paste a .conf file to check" labelPosition="top" hideLabel>
                    <TextArea
                        value={value.text}
                        rowsMin={10}
                        rowsMax={24}
                        onChange={(_e, data) => onChange({ ...value, text: data.value })}
                        spellCheck={false}
                    />
                </ControlGroup>
            </Mono>
            <div role="status" aria-live="polite">
                {outcome?.kind === 'empty' && <P>Paste a .conf file above, then choose Check.</P>}
                {outcome?.kind === 'unknown' && (
                    <P>None of these settings are in any spec the checker knows. Choose the file type from the list.</P>
                )}
                {outcome?.kind === 'checked' && (
                    <Summary>
                        <span>
                            Checked as{' '}
                            <InternalLink to={`/reference/${confArticleForFile(outcome.file)}`}>{outcome.file}</InternalLink>
                            {outcome.detected ? " (detected; choose another file above if that's wrong)" : ''}:{' '}
                            {plural(outcome.settings, 'setting')} in {plural(outcome.stanzas, 'stanza')}.
                        </span>
                        {outcome.findings.length ? (
                            <>
                                <StatusBadge value={plural(outcome.findings.filter((f) => f.severity === 'error').length, 'error')} kind="bad" />
                                <StatusBadge value={plural(outcome.findings.filter((f) => f.severity === 'warn').length, 'warning')} kind="warn" />
                            </>
                        ) : (
                            <StatusBadge value="No problems found" kind="good" />
                        )}
                    </Summary>
                )}
            </div>
            {outcome?.kind === 'checked' && outcome.findings.length > 0 && (
                <Table stripeRows>
                    <Table.Caption>Findings</Table.Caption>
                    <Table.Head>
                        <Table.HeadCell width={70}>Line</Table.HeadCell>
                        <Table.HeadCell>Stanza</Table.HeadCell>
                        <Table.HeadCell>Setting</Table.HeadCell>
                        <Table.HeadCell>Finding</Table.HeadCell>
                    </Table.Head>
                    <Table.Body>
                        {outcome.findings.map((f, i) => (
                            // eslint-disable-next-line react/no-array-index-key
                            <Table.Row key={`${f.line}-${i}`}>
                                <Table.Cell>{f.line}</Table.Cell>
                                <Table.Cell>{f.stanza === null ? '(none)' : <code>[{f.stanza}]</code>}</Table.Cell>
                                <Table.Cell>{f.setting ? <code>{f.setting}</code> : ''}</Table.Cell>
                                <Table.Cell>
                                    <div>
                                        <StatusBadge value={f.kind} kind={f.severity === 'error' ? 'bad' : 'warn'} /> {f.message}
                                        {f.suggestions.length > 0 && (
                                            <Chips>
                                                Reference:
                                                {[...new Set(f.suggestions)].map((name) => (
                                                    <SuggestionLink
                                                        key={name}
                                                        slug={confArticleForFile(outcome.file)}
                                                        name={name}
                                                        index={settingIndex}
                                                    />
                                                ))}
                                            </Chips>
                                        )}
                                    </div>
                                </Table.Cell>
                            </Table.Row>
                        ))}
                    </Table.Body>
                </Table>
            )}
        </div>
    );
}

export default ConfChecker;
