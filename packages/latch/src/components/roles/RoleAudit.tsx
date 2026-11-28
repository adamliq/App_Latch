import React, { useMemo, useState } from 'react';
import styled from 'styled-components';
import Button from '@splunk/react-ui/Button';
import ControlGroup from '@splunk/react-ui/ControlGroup';
import File from '@splunk/react-ui/File';
import Heading from '@splunk/react-ui/Heading';
import List from '@splunk/react-ui/List';
import Message from '@splunk/react-ui/Message';
import P from '@splunk/react-ui/Paragraph';
import TextArea from '@splunk/react-ui/TextArea';
import { mixins, variables } from '@splunk/themes';

import { ROLE_AUDIT_EXAMPLE, auditAuthorizeConf, isTemplateRole, roles } from '../../services/rolesService';
import type { AuditedRole, FindingSeverity } from '../../services/rolesService';
import { downloadFile, toCsv } from '../../utils/csv';

const SEVERITY_LABEL: Record<FindingSeverity, string> = { error: 'Error', warning: 'Warning', info: 'Note' };
const MESSAGE_TYPE: Record<FindingSeverity, 'error' | 'warning' | 'info'> = { error: 'error', warning: 'warning', info: 'info' };
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const RoleCard = styled.article`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};
    margin-bottom: ${variables.spacingMedium};
`;

const Meta = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall} ${variables.spacingLarge};
    ${mixins.typography('smallBody')};
    margin-bottom: ${variables.spacingSmall};
`;

const Actions = styled.div`
    display: flex;
    gap: ${variables.spacingSmall};
    flex-wrap: wrap;
    margin-top: ${variables.spacingSmall};
`;

/** Renders finding text, where `backticks` mark capability and role names. */
function FindingText({ text }: { text: string }): React.JSX.Element {
    return (
        <>
            {text.split(/(`[^`]+`)/g).map((part, index) =>
                part.startsWith('`') && part.endsWith('`') ? (
                    // eslint-disable-next-line react/no-array-index-key
                    <code key={index}>{part.slice(1, -1)}</code>
                ) : (
                    // eslint-disable-next-line react/no-array-index-key
                    <React.Fragment key={index}>{part}</React.Fragment>
                )
            )}
        </>
    );
}

function closestText(role: AuditedRole): string {
    const { closest } = role;
    if (!closest) return 'No known capabilities to compare';
    if (closest.covers) {
        return closest.size === role.knownEffective.size
            ? `Same capabilities as built-in ${closest.name}`
            : `Fits within built-in ${closest.name} (which grants ${closest.size - role.knownEffective.size} more)`;
    }
    const shown = closest.missing.slice(0, 6).join(', ');
    const more = closest.missing.length > 6 ? ` and ${closest.missing.length - 6} more` : '';
    return `Closest built-in: ${closest.name} (has ${closest.overlap} of ${role.knownEffective.size}; missing ${shown}${more})`;
}

interface RoleAuditProps {
    text: string;
    onTextChange: (text: string) => void;
    onEditInBuilder: (name: string, imports: string[], capabilities: string[]) => void;
    onCompare: (auditedRole: string, builtinRole: string) => void;
}

/** Audits a pasted or uploaded authorize.conf against the role/capability reference. */
function RoleAudit({ text, onTextChange, onEditInBuilder, onCompare }: RoleAuditProps): React.JSX.Element {
    const [fileName, setFileName] = useState('');
    const [fileError, setFileError] = useState('');
    const audit = useMemo(() => (text.trim() ? auditAuthorizeConf(text) : null), [text]);

    const counts = { error: 0, warning: 0 };
    audit?.results.forEach((role) =>
        role.findings.forEach((f) => {
            if (f.sev === 'error' || f.sev === 'warning') counts[f.sev] += 1;
        })
    );

    const exportCsv = () => {
        if (!audit) return;
        const rows: string[][] = [];
        audit.fileNotes.forEach((note) => rows.push(['(file)', 'Note', note]));
        audit.results.forEach((role) => {
            if (!role.findings.length) rows.push([`role_${role.name}`, 'OK', 'No problems found.']);
            role.findings.forEach((f) => rows.push([`role_${role.name}`, SEVERITY_LABEL[f.sev], f.text.replace(/`/g, '')]));
        });
        downloadFile('Splunk-authorize-conf-audit.csv', toCsv(['Role', 'Severity', 'Finding'], rows));
    };

    const editInBuilder = (role: AuditedRole) => {
        // The builder imports matrix roles only; capabilities from roles defined in the file are added directly.
        const builtinImports = role.imports
            .filter((imp) => imp.kind === 'builtin' && imp.matrixName && !isTemplateRole(imp.matrixName))
            .map((imp) => imp.matrixName as string);
        const covered = new Set(builtinImports.flatMap((name) => [...(roles.get(name)?.capabilities ?? [])]));
        onEditInBuilder(
            /^[a-z0-9_-]+$/.test(role.name) ? role.name : '',
            builtinImports,
            [...role.knownEffective].filter((cap) => !covered.has(cap))
        );
    };

    return (
        <div>
            <P>
                Paste an <code>authorize.conf</code> (or load the file) to check its roles: imports that can&apos;t
                resolve, loops, capability typos, redundant or ineffective lines, and missing prerequisites. Nothing
                leaves your browser.
            </P>
            <ControlGroup label="authorize.conf contents" labelPosition="top">
                <TextArea value={text} onChange={(_event, data) => onTextChange(data.value)} rowsMin={8} rowsMax={20} />
            </ControlGroup>
            <ControlGroup label="Or load a file" labelPosition="top" help={fileError || undefined} error={Boolean(fileError)}>
                <File
                    accept=".conf,.txt,text/plain"
                    onRequestAdd={(files) => {
                        const file = files[0];
                        if (!file) return;
                        if (file.size > MAX_FILE_BYTES) {
                            setFileError('That file is over 2 MB -- an authorize.conf is normally a few KB. Check you picked the right file.');
                            return;
                        }
                        file.text().then(
                            (content) => {
                                setFileError('');
                                setFileName(file.name);
                                onTextChange(content);
                            },
                            () => setFileError("That file couldn't be read. Try pasting its contents instead.")
                        );
                    }}
                    onRequestRemove={() => {
                        setFileName('');
                        onTextChange('');
                    }}
                >
                    {fileName && <File.Item name={fileName} />}
                </File>
            </ControlGroup>
            <Actions>
                <Button label="Load example" onClick={() => onTextChange(ROLE_AUDIT_EXAMPLE)} />
                <Button appearance="subtle" label="Clear" onClick={() => onTextChange('')} />
                <Button appearance="secondary" label="Export findings CSV" onClick={exportCsv} disabled={!audit?.results.length} />
            </Actions>
            {!audit ? (
                <P>Paste an authorize.conf above, or load a file.</P>
            ) : (
                <>
                    <P role="status">
                        {audit.results.length} role{audit.results.length === 1 ? '' : 's'}, {counts.error} error
                        {counts.error === 1 ? '' : 's'}, {counts.warning} warning{counts.warning === 1 ? '' : 's'}
                    </P>
                    {audit.fileNotes.length > 0 && (
                        <List>
                            {audit.fileNotes.map((note) => (
                                <List.Item key={note}>{note}</List.Item>
                            ))}
                        </List>
                    )}
                    {audit.results.map((role) => (
                        <RoleCard key={role.name} aria-labelledby={`audit-role-${role.name}`}>
                            <Heading level={4} id={`audit-role-${role.name}`}>
                                role_{role.name}
                            </Heading>
                            <Meta>
                                <span>
                                    Imports:{' '}
                                    {role.imports.length ? role.imports.map((imp) => imp.name).join('; ') : 'none'}
                                </span>
                                <span>
                                    <strong>{role.effective.size}</strong> capabilities ({role.inheritedCount} inherited +{' '}
                                    {role.ownCount} own)
                                </span>
                                {role.adminOnlyCount > 0 && <span>{role.adminOnlyCount} Admin-only</span>}
                                {role.indexesAllowed && (
                                    <span>
                                        srchIndexesAllowed <code>{role.indexesAllowed}</code>
                                    </span>
                                )}
                                {role.indexesDefault && (
                                    <span>
                                        srchIndexesDefault <code>{role.indexesDefault}</code>
                                    </span>
                                )}
                                <span>{closestText(role)}</span>
                            </Meta>
                            {role.findings.length === 0 ? (
                                <Message type="success">
                                    <P>No problems found.</P>
                                </Message>
                            ) : (
                                role.findings.map((finding) => (
                                    <Message key={finding.text} type={MESSAGE_TYPE[finding.sev]}>
                                        <P>
                                            <strong>{SEVERITY_LABEL[finding.sev]}:</strong> <FindingText text={finding.text} />
                                        </P>
                                    </Message>
                                ))
                            )}
                            <Actions>
                                <Button label="Edit in role builder" onClick={() => editInBuilder(role)} />
                                {role.closest && (
                                    <Button
                                        label={`Compare with ${role.closest.name}`}
                                        onClick={() => onCompare(role.name, (role.closest as { name: string }).name)}
                                    />
                                )}
                            </Actions>
                        </RoleCard>
                    ))}
                </>
            )}
        </div>
    );
}

export default RoleAudit;
