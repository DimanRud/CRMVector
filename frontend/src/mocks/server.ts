import { setupServer } from 'msw/node';
import { CrmEngine } from './engine';
import { createHandlers } from './handlers';

export const testEngine = new CrmEngine();
export const server = setupServer(...createHandlers(testEngine));
