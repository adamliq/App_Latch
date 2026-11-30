import '@testing-library/jest-dom';

// jsdom has no canvas: text measurement falls back to an estimate (as upstream's does).
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
