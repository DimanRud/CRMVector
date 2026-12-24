import { setupServer } from 'msw/node';
import { CrmEngine } from './engine';
import { createHandlers } from './handlers';

export const testEngine = new CrmEngine(typeof window !== 'undefined' ? window.localStorage : undefined);
export const server = setupServer(...createHandlers(testEngine));
