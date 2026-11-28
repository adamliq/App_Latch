export interface HealthCheckRow {
    testId: string;
    inputType: string;
    testName: string;
    /** Broader grouping, e.g. "Connectivity & Availability". */
    category: string;
    /** Narrower grouping within category, e.g. "Connectivity". */
    subcategory: string;
    testDescription: string;
    priority: string;
    passCriteria: string;
    failureAction: string;
    automation: string;
    frequency: string;
    splQuery: string;
    thresholds: string;
    lookbackWindow: string;
    owner: string;
    /** Name of a reusable SPL library entry this test's query is drawn from, if any. */
    splLibrary: string;
    /** Link to that SPL library entry, if any. */
    splLibraryLink: string;
    personalSplNotes: string;
    nodeCode: string;
}
