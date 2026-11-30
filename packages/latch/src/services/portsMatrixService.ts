/**
 * The component-to-component ports matrix's flow schema: one record per
 * source/destination component pair, plus which pairs each logging pattern
 * and each Splunk Validated Architecture topology uses.
 */
import portsJson from '../data/generated/ports-matrix.json';

export type PortFlow = Record<string, string> & {
    id: string;
    srcComponent: string;
    dstComponent: string;
    dstPort: string;
    transport: string;
    appProtocol: string;
    purpose: string;
    tlsCapability: string;
    requirement: string;
    firewallRule: string;
};

interface PortsMatrixData {
    flows: PortFlow[];
    columns: Array<[string, string]>;
    patternEdges: Record<string, Array<[string, string]>>;
    topologyLabels: Record<string, string>;
    topologyNotes: Record<string, string>;
    topologyEdges: Record<string, Array<[string, string]>>;
}

const data = portsJson as unknown as PortsMatrixData;

export const portFlows = data.flows;
/** [field, label] for every flow schema column, in upstream order. */
export const PORT_FLOW_COLUMNS = data.columns;
export const {topologyLabels} = data;
export const {topologyNotes} = data;
/** [source, destination] component pairs each logging pattern / topology uses. */
export const { patternEdges, topologyEdges } = data;

const flowIdByEdge = new Map<string, string>();
portFlows.forEach((flow) => flowIdByEdge.set(`${flow.srcComponent}|${flow.dstComponent}`, flow.id));

/** Flow ids for a list of [source, destination] component pairs (upstream flowIdsForEdgeList). */
export function flowIdsForEdges(edges: Array<[string, string]>): string[] {
    return edges.map(([src, dst]) => flowIdByEdge.get(`${src}|${dst}`)).filter((id): id is string => Boolean(id));
}

export const loggingPatternIds = Object.keys(data.patternEdges).sort((a, b) => a.localeCompare(b));
export const topologyIds = Object.keys(data.topologyLabels).filter((id) => data.topologyEdges[id]);

function membership(edges: Record<string, Array<[string, string]>>, ids: string[]): Map<string, string[]> {
    const byFlow = new Map<string, string[]>();
    ids.forEach((id) =>
        flowIdsForEdges(edges[id] || []).forEach((flowId) => {
            byFlow.set(flowId, [...(byFlow.get(flowId) || []), id]);
        })
    );
    return byFlow;
}

/** Logging patterns / topologies that use each flow. */
export const patternsByFlow = membership(data.patternEdges, loggingPatternIds);
export const topologiesByFlow = membership(data.topologyEdges, topologyIds);

const flowById = new Map(portFlows.map((flow) => [flow.id, flow]));

/** The flows a logging pattern needs, in its edge order (upstream flowSchemaRowsForPattern). */
export const flowsForPattern = (patternId: string): PortFlow[] =>
    flowIdsForEdges(data.patternEdges[patternId] || [])
        .map((id) => flowById.get(id))
        .filter((flow): flow is PortFlow => Boolean(flow));
