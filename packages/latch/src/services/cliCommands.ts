/**
 * The CLI commands reference as records: each `splunk` command, the objects
 * it operates on, and its examples split into prose and commands to copy.
 * Ported from upstream's initSplunkBin and binFilter, which do the same to
 * the page's table; cliCommands.test.ts compares the result with theirs.
 *
 * One deliberate difference: upstream's search text accidentally includes
 * its Copy buttons' own label, so "copy" matches every command with an
 * example. Here only the reference's own text is searched.
 */
import type { RichNode } from '../types/richContent';

export type CliExamplePart = { kind: 'prose'; nodes: RichNode[] } | { kind: 'command'; command: string };

export interface CliCommand {
    command: string;
    objects: string;
    /** In reading order: descriptions (text and inline code) and the commands they describe. */
    examples: CliExamplePart[];
    /** Its examples that say it removes or deletes something: the reason for a caution badge. */
    removes: string[];
    /** Lower-case text of everything shown for the command, for searching. */
    text: string;
}

const isElement = (node: RichNode | undefined, tag: string): node is [string, ...unknown[]] => Array.isArray(node) && node[0] === tag;

/** An element's children (the items after its tag and optional props). */
function childrenOf(node: RichNode): RichNode[] {
    if (!Array.isArray(node)) return [];
    const rest = node.slice(1);
    const hasProps = rest.length > 0 && typeof rest[0] === 'object' && rest[0] !== null && !Array.isArray(rest[0]);
    return (hasProps ? rest.slice(1) : rest) as RichNode[];
}

const textOf = (node: RichNode): string => (typeof node === 'string' ? node : childrenOf(node).map(textOf).join(''));

function findAll(nodes: RichNode[], tag: string, found: RichNode[] = []): RichNode[] {
    nodes.forEach((node) => {
        if (isElement(node, tag)) found.push(node);
        else found.push(...findAll(childrenOf(node), tag));
    });
    return found;
}

/**
 * An examples cell as parts: a command on a line of its own (between line
 * breaks) is an example to copy; one named inside a sentence stays in the
 * prose. The line breaks around a command go with it.
 */
function exampleParts(cell: RichNode[]): CliExamplePart[] {
    const ownLine = (node: RichNode | undefined) => node === undefined || isElement(node, 'br');
    const isCommand = cell.map((node, index) => isElement(node, 'code') && ownLine(cell[index - 1]) && ownLine(cell[index + 1]));
    const parts: CliExamplePart[] = [];
    let prose: RichNode[] = [];
    const flush = () => {
        if (prose.some((node) => textOf(node).trim() !== '')) parts.push({ kind: 'prose', nodes: prose });
        prose = [];
    };
    cell.forEach((node, index) => {
        if (isCommand[index]) {
            flush();
            parts.push({ kind: 'command', command: textOf(node) });
        } else if (!(isElement(node, 'br') && (isCommand[index - 1] || isCommand[index + 1]))) {
            prose.push(node);
        }
    });
    flush();
    return parts;
}

/** The numbered example descriptions that begin "Removes" or "Deletes", without their numbers. */
function removals(parts: CliExamplePart[]): string[] {
    const prose = parts
        .filter((part): part is Extract<CliExamplePart, { kind: 'prose' }> => part.kind === 'prose')
        .map((part) => part.nodes.map(textOf).join(''))
        .join(' ');
    return prose
        .split(/(?=\b\d+\.\s)/)
        .map((text) => text.trim())
        .filter((text) => /^\d+\.\s+(Removes|Deletes)\b/.test(text))
        .map((text) => text.replace(/^\d+\.\s+/, ''));
}

/** The commands in the page's reference table (its body rows: command, objects, examples). */
export function parseCliCommands(body: RichNode[]): CliCommand[] {
    return findAll(body, 'tr')
        .map((row) => childrenOf(row).filter((cell) => isElement(cell, 'td')))
        .filter((cells) => cells.length === 3)
        .map(([commandCell, objectsCell, examplesCell]) => {
            const command = textOf(commandCell).trim();
            const objects = textOf(objectsCell).trim();
            const examples = exampleParts(childrenOf(examplesCell));
            const removes = removals(examples);
            const shown = [
                command,
                removes.length ? 'Removes' : '',
                objects,
                ...examples.map((part) => (part.kind === 'command' ? part.command : part.nodes.map(textOf).join(''))),
            ];
            return { command, objects, examples, removes, text: shown.join('\n').toLowerCase() };
        });
}

/** What the page says before its table (its heading and introduction): the body without the table and script-filled slots. */
export function cliIntroduction(body: RichNode[]): RichNode[] {
    const blocks = body.length === 1 && isElement(body[0], 'div') ? childrenOf(body[0]) : body;
    return blocks.filter((node) => !isElement(node, 'slot') && !isElement(node, 'table') && findAll(childrenOf(node), 'table').length === 0);
}

/** The caution badge's explanation, as upstream words it. */
export const cautionTitle = (command: CliCommand): string => `From its examples: ${command.removes.join(' / ')}`;

/** The commands whose text contains the search (any case); all of them for an empty search. */
export function filterCliCommands(commands: CliCommand[], query: string): CliCommand[] {
    const q = query.trim().toLowerCase();
    return q ? commands.filter((command) => command.text.includes(q)) : commands;
}

/** Upstream's count line: shown only while a search is active. */
export const cliCountText = (shown: number, total: number, query: string): string => (query.trim() ? `${shown} of ${total} commands match` : '');
