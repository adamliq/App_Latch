export interface SourceCatalogueRecord {
    sourceId: string;
    dataSource: string;
    category: string;
    subCategory: string;
    expectedEvents: string;
    useCases: string;
    priority: string;
    exampleTechnologies: string;
    coverageState: string;
    assuranceState: string;
    mappedComponentIds: string;
    mappedPlatformIds: string;
    mappedOnboardingIds: string;
    averageCim: string;
    averageDetectionCoverage: string;
    note: string;
    requiredEventTypes: string;
    criticalCollectionFocus: string;
    minimumRequiredFields: string;
    acscIsmControlThemes: string;
    validationQuestions: string;
}

export interface SourceEventTypeRecord {
    splitEventTypeId: string;
    sourceEventRequirementId: string;
    sourceId: string;
    dataSource: string;
    eventCategory: string;
    focusGroup: string;
    importance: string;
    priority: string;
    requiredEventType: string;
    controlTheme: string;
    monitoringPurpose: string;
    minimumFields: string;
    /** MITRE ATT&CK data component this event type supports detecting, if mapped. */
    mitreDataComponent: string;
    /** Splunk Common Information Model data model this event type maps to, if any. */
    splunkCim: string;
    collectionNotes: string;
    coverageState: string;
    assuranceState: string;
}
