// Single source of truth for cross-module types (spec 1.2, 8.2).
// Import from '@docflow/shared-types' in the API and both portals — never redefine per module.
export * from './enums';
export * from './common';
export * from './auth';
export * from './events';
