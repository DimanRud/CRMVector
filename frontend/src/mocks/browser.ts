import { setupWorker } from 'msw/browser';
import { CrmEngine } from './engine';
import { createHandlers } from './handlers';

export const mockEngine = new CrmEngine(window.localStorage);
export const worker = setupWorker(...createHandlers(mockEngine));
