// Phase 0 Security Rules Verification Harness (Dirty Dozen Test Cases)
// Designed for @firebase/rules-unit-testing when running against Firestore Emulator.

export interface SecurityTestCase {
  id: string;
  title: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
  description: string;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    title: 'Unauthenticated Product List',
    operation: 'list',
    path: '/stores/store_owner1/products',
    expected: 'PERMISSION_DENIED',
    description: 'Anonymous/unauthenticated request must be denied.'
  },
  {
    id: 'DD-02',
    title: 'Email Spoof Without Verification',
    operation: 'create',
    path: '/stores/store_spoof',
    expected: 'PERMISSION_DENIED',
    description: 'Token claiming bootstrap admin email with email_verified=false must be denied.'
  },
  {
    id: 'DD-03',
    title: 'Shadow Field Injection on Product Create',
    operation: 'create',
    path: '/stores/store_owner1/products/prod_shadow',
    expected: 'PERMISSION_DENIED',
    description: 'Payload containing extra unallowed key adminBypass must be rejected by hasOnly.'
  },
  {
    id: 'DD-04',
    title: 'Cashier Role Escalation',
    operation: 'update',
    path: '/stores/store_owner1/staff/cashier_1',
    expected: 'PERMISSION_DENIED',
    description: 'Cashier attempting to set role=Owner must be rejected.'
  },
  {
    id: 'DD-05',
    title: 'Document ID Poisoning',
    operation: 'create',
    path: '/stores/store_owner1/products/bad$id!payload',
    expected: 'PERMISSION_DENIED',
    description: 'Non-alphanumeric document ID must fail isValidId regex.'
  },
  {
    id: 'DD-06',
    title: 'Backdated Timestamp Forgery',
    operation: 'create',
    path: '/stores/store_owner1/sales/sale_backdate',
    expected: 'PERMISSION_DENIED',
    description: 'createdAt != request.time must be rejected.'
  },
  {
    id: 'DD-07',
    title: 'OwnerId Hijack on Update',
    operation: 'update',
    path: '/stores/store_owner1/products/prod_1',
    expected: 'PERMISSION_DENIED',
    description: 'Mutating immutable ownerId field must fail.'
  },
  {
    id: 'DD-08',
    title: 'Audit Log Deletion Attempt',
    operation: 'delete',
    path: '/stores/store_owner1/auditLogs/log_1',
    expected: 'PERMISSION_DENIED',
    description: 'Audit logs are strictly immutable.'
  },
  {
    id: 'DD-09',
    title: 'Closed Shift Modification by Cashier',
    operation: 'update',
    path: '/stores/store_owner1/shifts/shift_closed',
    expected: 'PERMISSION_DENIED',
    description: 'Closed shift terminal state cannot be modified by non-owner.'
  },
  {
    id: 'DD-10',
    title: 'Cross-Store Customer List Scraping',
    operation: 'list',
    path: '/stores/store_owner1/customers',
    expected: 'PERMISSION_DENIED',
    description: 'User from store_owner2 querying store_owner1 customers must fail.'
  },
  {
    id: 'DD-11',
    title: 'Negative Sell Price Value Poisoning',
    operation: 'update',
    path: '/stores/store_owner1/products/prod_1',
    expected: 'PERMISSION_DENIED',
    description: 'isValidProduct rejects negative sellPrice.'
  },
  {
    id: 'DD-12',
    title: 'Unbounded Items Array Exhaustion',
    operation: 'create',
    path: '/stores/store_owner1/sales/sale_huge',
    expected: 'PERMISSION_DENIED',
    description: 'Sale items list > 50 entries must be rejected.'
  }
];
