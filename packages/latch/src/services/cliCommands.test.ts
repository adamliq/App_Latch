import fixtures from '../test/fixtures/upstream-cli-commands.json';
import page from '../data/generated/content/pages/refSplunkBin.json';
import { cautionTitle, cliCountText, filterCliCommands, parseCliCommands } from './cliCommands';
import type { RichNode } from '../types/richContent';

const commands = parseCliCommands(page.body as RichNode[]);

describe('CLI commands (against the upstream implementation)', () => {
    it('reads the same commands, in order, with the same commands to copy', () => {
        expect(commands.map((c) => c.command)).toEqual(fixtures.rows.map((r) => r.command));
        commands.forEach((command, i) => {
            const copied = command.examples.filter((part) => part.kind === 'command').map((part) => (part.kind === 'command' ? part.command : ''));
            expect(copied).toEqual(fixtures.rows[i].commands);
        });
    });

    it('gives a caution badge to the same commands, for the same reason', () => {
        commands.forEach((command, i) => {
            expect(command.removes.length ? cautionTitle(command) : null).toBe(fixtures.rows[i].caution);
        });
        expect(commands.filter((c) => c.removes.length).map((c) => c.command)).toEqual(['clean', 'remove']);
    });

    it('leaves the same commands for a search, with the same count line', () => {
        // Upstream's text also holds its Copy buttons' label, so "copy" matches there; that isn't reproduced.
        const searches = fixtures.searches.filter((s) => s.query.trim().toLowerCase() !== 'copy');
        expect(searches.length).toBeGreaterThan(10);
        searches.forEach(({ query, shown, count, indexShown }) => {
            const left = filterCliCommands(commands, query).map((c) => c.command);
            expect(left).toEqual(shown);
            expect(left).toEqual(indexShown);
            expect(cliCountText(left.length, commands.length, query)).toBe(count);
        });
    });

    it('searches only the reference itself, not the Copy buttons', () => {
        const upstream = fixtures.searches.find((s) => s.query === 'copy');
        expect(upstream?.shown.length).toBe(28);
        expect(filterCliCommands(commands, 'copy').length).toBeLessThan(28);
    });

    it('keeps a command named inside a sentence in the prose', () => {
        const cmd = commands.find((c) => c.command === 'cmd');
        expect(cmd?.examples.filter((part) => part.kind === 'command').map((part) => (part.kind === 'command' ? part.command : ''))).toEqual([
            './splunk cmd /bin/ls',
            './splunk cmd locktest',
        ]);
        expect(JSON.stringify(cmd?.examples)).toContain('splunk envvars');
    });
});
