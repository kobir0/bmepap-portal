import type { UserRole } from '../types';

/**
 * Single source of truth for BMEPAP 5-tier RBAC permissions:
 * - visitor    : Default sign-up role. Basic read-only anonymous overview only (zero personal data).
 * - operator   : Fill/edit own forms, view workspace/analytics/records. No bulk export/import, no admin panel.
 * - admin      : Almost everything (forms, records, export/import, admin overview, audit, danger zone),
 *                EXCEPT managing user access (/admin/users) and editing Apps Script / Sync credentials.
 * - supervisor : Full access (equal to executive on all routes, user access, and Apps Script config).
 * - executive  : Full owner access (protected from downgrade by non-executives).
 */
export const isFullAccessRole = (role?: UserRole | null): boolean =>
  role === 'executive' || role === 'supervisor';

export const isAdminPanelRole = (role?: UserRole | null): boolean =>
  role === 'executive' || role === 'supervisor' || role === 'admin';

export const isWorkspaceRole = (role?: UserRole | null): boolean =>
  role === 'executive' || role === 'supervisor' || role === 'admin' || role === 'operator';

export const canFillSurveyForms = (role?: UserRole | null): boolean =>
  isWorkspaceRole(role);

export const canManageUserAccess = (role?: UserRole | null): boolean =>
  isFullAccessRole(role);

export const canEditSyncCredentials = (role?: UserRole | null): boolean =>
  isFullAccessRole(role);

export const canExportOrImportData = (role?: UserRole | null): boolean =>
  isAdminPanelRole(role);

export const canOverrideCollector = (role?: UserRole | null): boolean =>
  isAdminPanelRole(role);
