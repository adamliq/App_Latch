import React from 'react';

import type { JourneyMapDrawing, SvgNode } from '../../services/journeyMap';

/** SVG attribute names as React props: class, tabindex and kebab-case presentation attributes. */
function propName(name: string): string {
    if (name === 'class') return 'className';
    if (name === 'tabindex') return 'tabIndex';
    if (name.startsWith('data-') || name.startsWith('aria-')) return name;
    return name.replace(/-([a-z])/g, (_m, c: string) => c.toUpperCase());
}

/** "fill:#fff;stroke-width:2" as a React style object. */
function styleObject(style: string): React.CSSProperties {
    return Object.fromEntries(
        style
            .split(';')
            .filter(Boolean)
            .map((rule) => {
                const [key, value] = rule.split(':');
                return [propName(key.trim()), value.trim()];
            })
    );
}

function render(node: SvgNode | string, key: number): React.ReactNode {
    if (typeof node === 'string') return node;
    const props: Record<string, unknown> = { key };
    Object.entries(node.attrs).forEach(([name, value]) => {
        props[propName(name)] = name === 'style' ? styleObject(value) : value;
    });
    return React.createElement(node.tag, props, ...node.children.map(render));
}

export interface JourneySvgProps {
    drawing: JourneyMapDrawing;
    /** A station (or a state on the lane) was chosen. */
    onSelect: (id: string, focus: boolean) => void;
    /** A log source journey step on the detection route's rail was chosen. */
    onRouteLink: (id: string) => void;
    /** Arrow keys step through the stations. */
    onStep: (delta: number) => void;
    svgRef?: React.Ref<SVGSVGElement>;
}

const STEP_KEYS: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/**
 * The journey map, drawn from its element tree. Stations are focusable
 * buttons: Enter or Space selects, the arrow keys move along the route.
 */
function JourneySvg({ drawing, onSelect, onRouteLink, onStep, svgRef }: JourneySvgProps): React.JSX.Element {
    const target = (event: React.SyntheticEvent) => (event.target as Element).closest('[data-item], [data-item-link], [data-route-link]') as HTMLElement | null;
    return (
        <svg
            ref={svgRef}
            viewBox={`0 0 ${drawing.width} ${drawing.height}`}
            style={{ maxWidth: drawing.width, minWidth: Math.round(drawing.width * 0.885) }}
            role="group"
            aria-label={drawing.label}
            fontFamily="system-ui,-apple-system,Segoe UI,sans-serif"
            onClick={(event) => {
                const hit = target(event);
                if (!hit) return;
                if (hit.dataset.routeLink) onRouteLink(hit.dataset.routeLink);
                else onSelect((hit.dataset.item || hit.dataset.itemLink) as string, Boolean(hit.dataset.item));
            }}
            onKeyDown={(event) => {
                const hit = target(event);
                if (hit && (event.key === 'Enter' || event.key === ' ')) {
                    event.preventDefault();
                    if (hit.dataset.routeLink) onRouteLink(hit.dataset.routeLink);
                    else if (hit.dataset.item) onSelect(hit.dataset.item, true);
                    return;
                }
                const delta = STEP_KEYS[event.key];
                if (delta) {
                    event.preventDefault();
                    onStep(delta);
                }
            }}
        >
            {drawing.nodes.map(render)}
        </svg>
    );
}

export default JourneySvg;
