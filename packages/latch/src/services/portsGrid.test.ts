import fixtures from '../test/fixtures/upstream-ports-grid.json';
import {
    GRID_CSV_FILE,
    cleanPortOverrides,
    displayCell,
    firewallRulesCsv,
    firewallScope,
    gridCells,
    gridComponents,
    gridCsv,
    gridState,
    isValidPortInput,
    overrideStatus,
    tlsBadges,
    withPortInput,
} from './portsGrid';
import type { GridFilter, PortOverrides } from './portsGrid';

interface Scenario {
    filter: { pattern?: string; topology?: string; group?: string; search?: string; hideEmpty?: boolean };
    rows: number[];
    columns: number[];
    highlightedRows: number[];
    highlightedColumns: number[];
    highlightedCells: Array<[number, number]>;
    caption: string;
    stats: [string, string];
    gridCsv?: { fileName: string; content: string };
    firewall?: { none?: string; fileName?: string; context?: string; ids?: string[]; content?: string };
}

const scenarios = fixtures.scenarios as unknown as Scenario[];
const BOM = '\uFEFF';

function filterOf(s: Scenario['filter']): GridFilter {
    if (s.pattern) return { kind: 'pattern', id: s.pattern };
    if (s.topology) return { kind: 'topology', id: s.topology };
    if (s.group) return { kind: 'group', group: s.group };
    if (s.search !== undefined) return { kind: 'search', query: s.search };
    return { kind: 'none' };
}

const describeFilter = (s: Scenario['filter']) => JSON.stringify(s);
const sortCells = (cells: Array<[number, number]>) => [...cells].sort((a, b) => a[0] - b[0] || a[1] - b[1]);

describe('ports matrix grid (against upstream’s own grid code)', () => {
    it('has the 52 components and 191 flow cells', () => {
        expect(gridComponents).toHaveLength(52);
        expect(gridCells).toHaveLength(191);
    });

    it('shows, highlights and describes the same view for every filter', () => {
        expect(scenarios.length).toBeGreaterThan(60);
        scenarios.forEach((scenario) => {
            const state = gridState(filterOf(scenario.filter), Boolean(scenario.filter.hideEmpty));
            const label = describeFilter(scenario.filter);
            expect({ label, rows: state.rows, columns: state.columns }).toEqual({ label, rows: scenario.rows, columns: scenario.columns });
            expect({ label, rows: state.highlightedRows, columns: state.highlightedColumns }).toEqual({
                label,
                rows: scenario.highlightedRows,
                columns: scenario.highlightedColumns,
            });
            expect({ label, cells: sortCells(state.highlightedCells) }).toEqual({ label, cells: sortCells(scenario.highlightedCells) });
            expect({ label, caption: state.caption, stats: state.stats }).toEqual({ label, caption: scenario.caption, stats: scenario.stats });
        });
    });

    it('exports the visible matrix and the firewall rules as upstream does', () => {
        let grids = 0;
        let fullRules = 0;
        scenarios.forEach((scenario) => {
            const filter = filterOf(scenario.filter);
            const state = gridState(filter, Boolean(scenario.filter.hideEmpty));
            if (scenario.gridCsv) {
                grids += 1;
                expect(GRID_CSV_FILE).toBe(scenario.gridCsv.fileName);
                expect(BOM + gridCsv(state, {})).toBe(scenario.gridCsv.content);
            }
            if (!scenario.firewall) return;
            const rules = firewallRulesCsv(filter, state, {});
            if (scenario.firewall.none) {
                expect({ label: describeFilter(scenario.filter), rules }).toEqual({ label: describeFilter(scenario.filter), rules: null });
                return;
            }
            expect(rules?.fileName).toBe(scenario.firewall.fileName);
            if (scenario.firewall.content) {
                fullRules += 1;
                expect(BOM + rules!.content).toBe(scenario.firewall.content);
            } else {
                const scope = firewallScope(filter, state);
                expect({ context: scope.context, ids: [...new Set(scope.flowIds)] }).toEqual({ context: scenario.firewall.context, ids: scenario.firewall.ids });
            }
        });
        expect(grids).toBeGreaterThanOrEqual(3);
        expect(fullRules).toBeGreaterThanOrEqual(1);
    });

    it('badges the same cells with the same TLS defaults', () => {
        const ours = [...tlsBadges.entries()]
            .map(([key, badges]) => [...key.split('|').map(Number), badges.map((b) => [b.status, b.title])])
            .sort((a, b) => (a[0] as number) - (b[0] as number) || (a[1] as number) - (b[1] as number));
        expect(ours).toEqual(fixtures.tls);
    });
});

describe('custom ports (against upstream)', () => {
    it('reads a stored list back the same way', () => {
        fixtures.stored.forEach(([raw, expected]) => {
            let parsed: unknown = {};
            try {
                parsed = JSON.parse(raw as string);
            } catch {
                parsed = {};
            }
            expect(cleanPortOverrides(parsed)).toEqual(expected);
        });
    });

    it('rewrites the same cells, rules and exports', () => {
        fixtures.overrideRuns.forEach((run) => {
            const overrides = Object.entries(run.overrides).reduce<PortOverrides>((current, [key, value]) => withPortInput(current, key, value), {});
            expect(overrides).toEqual(run.overrides);
            expect(overrideStatus(overrides)).toBe(run.status);

            const changed = gridCells
                .map((cell) => [cell, displayCell(cell, overrides)] as const)
                .filter(([, shown]) => shown.overridden)
                .map(([cell, shown]) => [cell.src, cell.dst, shown.lines, `Custom port applied (${shown.overridden})`]);
            expect(changed).toEqual(run.changed);

            const pattern = run.patternFirewall.fileName.replace(/^Splunk-Firewall-Rules-|\.csv$/g, '');
            const filter: GridFilter = { kind: 'pattern', id: pattern };
            expect(BOM + firewallRulesCsv(filter, gridState(filter, false), overrides)!.content).toBe(run.patternFirewall.content);
            const full = gridState({ kind: 'none' }, false);
            if (run.gridCsv) expect(BOM + gridCsv(full, overrides)).toBe(run.gridCsv.content);
            if (run.firewall) expect(BOM + firewallRulesCsv({ kind: 'none' }, full, overrides)!.content).toBe(run.firewall.content);
        });
    });

    it('accepts a blank entry or a port from 1 to 65535', () => {
        expect(['', ' ', '1', '8089', '65535'].every(isValidPortInput)).toBe(true);
        expect(['0', '65536', '80a', '-1', '1.5'].some(isValidPortInput)).toBe(false);
        expect(withPortInput({ mgmt: '18089' }, 'mgmt', 'abc')).toEqual({ mgmt: '18089' });
        expect(withPortInput({ mgmt: '18089' }, 'mgmt', '')).toEqual({});
        expect(withPortInput({}, 'mgmt', '8089')).toEqual({});
        expect(withPortInput({}, 's2s', '019997')).toEqual({ s2s: '19997' });
    });
});
