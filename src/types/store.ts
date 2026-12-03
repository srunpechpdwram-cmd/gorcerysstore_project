import type { Timestamp } from 'firebase/firestore';

export type LanguageCode = 'km' | 'en';
export type UserRole = 'Owner' | 'Manager' | 'Cashier' | 'Stock keeper';
export type ProductUnit = 'kg' | 'pack' | 'bottle' | 'case' | 'piece';
export type PaymentMethod = 'Cash' | 'ABA/KHQR' | 'Card' | 'Credit';
export type SaleStatus = 'completed' | 'held' | 'returned';
export type PurchaseStatus = 'pending' | 'received' | 'returned' | 'cancelled';
export type ExpenseCategory = 'Electricity' | 'Water' | 'Rent' | 'Salary' | 'Supplies' | 'Other';
export type CustomerTier = 'Regular' | 'Silver' | 'Gold';
export type MovementType =
  | 'sale'
  | 'purchase'
  | 'adjustment_lost'
  | 'adjustment_damaged'
  | 'adjustment_expired'
  | 'transfer'
  | 'stocktake'
  | 'return_sale'
  | 'return_supplier';

export type ModuleKey =
  | 'dashboard'
  | 'pos'
  | 'products'
  | 'inventory'
  | 'purchases'
  | 'suppliers'
  | 'customers'
  | 'sales'
  | 'promotions'
  | 'finance'
  | 'reports'
  | 'users'
  | 'settings'
  | 'profile';

// Validation synchronicity bounds matching firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  STORE_NAME_MAX: 120,
  PRODUCT_NAME_MAX: 140,
  BARCODE_MAX: 64,
  CATEGORY_MAX: 80,
  BRAND_MAX: 80,
  ADDRESS_MAX: 240,
  PHONE_MAX: 40,
  EMAIL_MAX: 160,
  URL_MAX: 500,
  NOTE_MAX: 300,
  REASON_MAX: 240,
  STAFF_UIDS_MAX: 20,
  LINE_ITEMS_MAX: 50,
} as const;

export interface BranchItem {
  id: string;
  name: string;
  address: string;
  isMain: boolean;
}

export interface StoreConfig {
  id: string;
  ownerId: string;
  ownerEmail: string;
  staffUids: string[];
  name: string;
  nameKm?: string;
  address?: string;
  phone?: string;
  logoUrl?: string;
  vatRate: number;
  exchangeRateKhr: number;
  receiptFooter?: string;
  receiptPaperWidth?: '58mm' | '80mm';
  defaultLanguage?: LanguageCode;
  branches?: BranchItem[];
  paymentMethods?: PaymentMethod[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface StaffMember {
  uid: string;
  ownerId: string;
  staffUids: string[];
  displayName: string;
  email: string;
  phone?: string;
  role: UserRole;
  branchId?: string;
  status: 'active' | 'inactive';
  permissions?: ModuleKey[];
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Product {
  id: string;
  ownerId: string;
  staffUids: string[];
  name: string;
  nameKm?: string;
  barcode: string;
  category: string;
  brand?: string;
  unit: ProductUnit;
  costPrice: number;
  sellPrice: number;
  stockQty: number;
  reorderLevel: number;
  branchId?: string;
  expiryDate?: string;
  imageUrl?: string;
  isActive: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface InventoryMovement {
  id: string;
  ownerId: string;
  staffUids: string[];
  productId: string;
  productName: string;
  type: MovementType;
  qtyDelta: number;
  previousQty: number;
  newQty: number;
  fromBranch?: string;
  toBranch?: string;
  reason?: string;
  performedBy: string;
  performedByName?: string;
  createdAt?: Timestamp | unknown;
}

export interface Supplier {
  id: string;
  ownerId: string;
  staffUids: string[];
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  payableBalance: number;
  totalPurchased: number;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface PurchaseLineItem {
  productId: string;
  productName: string;
  unit: ProductUnit;
  qty: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  ownerId: string;
  staffUids: string[];
  poNumber: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseLineItem[];
  totalAmount: number;
  paidAmount: number;
  status: PurchaseStatus;
  note?: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Customer {
  id: string;
  ownerId: string;
  staffUids: string[];
  name: string;
  phone?: string;
  address?: string;
  loyaltyPoints: number;
  tier: CustomerTier;
  debtBalance: number;
  totalSpent: number;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface SaleLineItem {
  productId: string;
  productName: string;
  nameKm?: string;
  barcode: string;
  unit: ProductUnit;
  qty: number;
  freeQty?: number;
  unitPrice: number;
  unitCost: number;
  discountPct: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  ownerId: string;
  staffUids: string[];
  invoiceNumber: string;
  items: SaleLineItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  costTotal: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  changeAmount?: number;
  status: SaleStatus;
  customerId?: string;
  customerName?: string;
  couponCode?: string;
  cashierId: string;
  cashierName?: string;
  shiftId?: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Shift {
  id: string;
  ownerId: string;
  staffUids: string[];
  cashierId: string;
  cashierName: string;
  openingCash: number;
  expectedCash: number;
  closingCash?: number;
  totalSales: number;
  status: 'open' | 'closed';
  openedAt?: Timestamp | unknown;
  closedAt?: string;
  note?: string;
}

export interface Promotion {
  id: string;
  ownerId: string;
  staffUids: string[];
  name: string;
  type: 'percentage' | 'fixed' | 'coupon' | 'buy_x_get_y';
  code?: string;
  value: number;
  minSpend?: number;
  buyQty?: number;
  getQty?: number;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Expense {
  id: string;
  ownerId: string;
  staffUids: string[];
  category: ExpenseCategory;
  description: string;
  amount: number;
  date: string;
  recordedBy: string;
  createdAt?: Timestamp | unknown;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  staffUids: string[];
  actorId: string;
  actorName: string;
  actorRole?: string;
  action: string;
  module: string;
  details?: string;
  createdAt?: Timestamp | unknown;
}

export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, ModuleKey[]> = {
  Owner: [
    'dashboard', 'pos', 'products', 'inventory', 'purchases', 'suppliers',
    'customers', 'sales', 'promotions', 'finance', 'reports', 'users', 'settings', 'profile'
  ],
  Manager: [
    'dashboard', 'pos', 'products', 'inventory', 'purchases', 'suppliers',
    'customers', 'sales', 'promotions', 'finance', 'reports', 'profile'
  ],
  Cashier: ['dashboard', 'pos', 'customers', 'sales', 'profile'],
  'Stock keeper': ['dashboard', 'products', 'inventory', 'purchases', 'suppliers', 'reports', 'profile'],
};

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, FIELD_LIMITS.ID_MAX);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

export function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}
