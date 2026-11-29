import React from 'react';
import styled from 'styled-components';
import Badge from '@splunk/react-ui/Badge';
import { mixins, variables } from '@splunk/themes';

import { statusKind } from '../services/assuranceService';
import type { StatusKind } from '../services/assuranceService';
import { mutedText } from '../theme';

const BADGE_TYPES: Record<StatusKind, 'notificationPositive' | 'notificationCaution' | 'notificationNegative' | 'severityUnknown'> = {
    good: 'notificationPositive',
    warn: 'notificationCaution',
    bad: 'notificationNegative',
    neutral: 'severityUnknown',
};

/** A status value shown as a SUIT badge coloured by its meaning (good / warning / bad / neutral). */
export function StatusBadge({ value, kind }: { value: string; kind?: StatusKind }): React.JSX.Element {
    if (!value) return <span>—</span>;
    return <Badge label={value} type={BADGE_TYPES[kind ?? statusKind(value)]} />;
}

/** A wrapping row of badges and links, e.g. at the top of a detail dialog. */
export const BadgeRow = styled.div`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    align-items: center;
    margin: 0 0 ${variables.spacingMedium};
`;

const Kpis = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: ${variables.spacingMedium};
    margin-bottom: ${variables.spacingLarge};
`;

const Kpi = styled.div`
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    padding: ${variables.spacingMedium};

    > span {
        ${mixins.typography('smallBody')};
        color: ${mutedText};
        display: block;
    }
    > strong {
        ${mixins.typography('title3')};
        display: block;
        margin: ${variables.spacingXSmall} 0;
    }
    > small {
        ${mixins.typography('smallBody')};
        color: ${mutedText};
    }
`;

export interface KpiItem {
    label: string;
    value: string;
    note?: string;
}

/** A row of headline figures. */
export function KpiCards({ items, label }: { items: KpiItem[]; label: string }): React.JSX.Element {
    return (
        <Kpis role="list" aria-label={label}>
            {items.map((item) => (
                <Kpi key={item.label} role="listitem">
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                    {item.note && <small>{item.note}</small>}
                </Kpi>
            ))}
        </Kpis>
    );
}

const Track = styled.span`
    display: inline-block;
    width: 80px;
    height: 6px;
    border-radius: 3px;
    background: ${variables.backgroundColorSection};
    overflow: hidden;
    margin-inline-end: ${variables.spacingSmall};
    vertical-align: middle;
`;

const Fill = styled.span`
    display: block;
    height: 100%;
    background: ${variables.interactiveColorPrimary};
`;

/** A percentage score with a small bar, or "Not assessed". */
export function ScoreBar({ value }: { value: number | null }): React.JSX.Element {
    if (value === null || !Number.isFinite(value)) return <StatusBadge value="Not assessed" kind="neutral" />;
    const bounded = Math.max(0, Math.min(100, value));
    return (
        <span>
            <Track aria-hidden="true">
                <Fill style={{ width: `${bounded}%` }} />
            </Track>
            {value.toFixed(value % 1 ? 1 : 0)}%
        </span>
    );
}
