import { serverTimestamp } from 'firebase/firestore';
import type {
  StoreConfig,
  StaffMember,
  Product,
  Supplier,
  Customer,
  Promotion,
  Expense,
} from '../types/store';
import { ROLE_DEFAULT_PERMISSIONS } from '../types/store';

export const STORE_ASSETS = {
  logo: '/src/assets/images/store_emblem_1796310583105.jpg',
  rice: '/src/assets/images/prod_jasmine_rice_1796310584093.jpg',
  beverage: '/src/assets/images/prod_beverage_pack_1796310584242.jpg',
  produce: '/src/assets/images/prod_fresh_produce_1796310584813.jpg',
  oil: '/src/assets/images/prod_cooking_oil_1796310585427.jpg',
};

export function buildInitialStore(storeId: string, ownerUid: string, ownerEmail: string): StoreConfig {
  return {
    id: storeId,
    ownerId: ownerUid,
    ownerEmail,
    staffUids: [ownerUid],
    name: 'PhsarPro Market',
    nameKm: 'ម៉ាតផ្សារប្រូ ចាប់ហួយ',
    address: 'No. 128, Street 271, Phnom Penh, Cambodia',
    phone: '012 889 900',
    logoUrl: STORE_ASSETS.logo,
    vatRate: 10,
    exchangeRateKhr: 4100,
    receiptFooter: 'សូមអរគុណដែលបានទិញទំនិញ! Thank you for shopping with us.',
    receiptPaperWidth: '80mm',
    defaultLanguage: 'km',
    branches: [
      { id: 'branch_main', name: 'Main Store (សាខាទី១)', address: 'Phnom Penh', isMain: true },
      { id: 'branch_wh', name: 'Central Warehouse (ឃ្លាំងកណ្តាល)', address: 'Sen Sok', isMain: false },
    ],
    paymentMethods: ['Cash', 'ABA/KHQR', 'Card', 'Credit'],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function buildInitialOwnerStaff(
  ownerUid: string,
  displayName: string,
  email: string
): StaffMember {
  return {
    uid: ownerUid,
    ownerId: ownerUid,
    staffUids: [ownerUid],
    displayName: displayName || 'Store Owner',
    email,
    phone: '012 889 900',
    role: 'Owner',
    branchId: 'branch_main',
    status: 'active',
    permissions: ROLE_DEFAULT_PERMISSIONS.Owner,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export function buildSeedProducts(ownerUid: string): Product[] {
  const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  const in120Days = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
  const in365Days = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);

  return [
    {
      id: 'prod_rice_5kg',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Angkor Jasmine Rice 5kg',
      nameKm: 'អង្ករផ្កាម្លិះ ៥គីឡូ',
      barcode: '8850123000101',
      category: 'Grains & Rice',
      brand: 'Angkor Harvest',
      unit: 'pack',
      costPrice: 5.2,
      sellPrice: 6.8,
      stockQty: 42,
      reorderLevel: 15,
      branchId: 'branch_main',
      expiryDate: in365Days,
      imageUrl: STORE_ASSETS.rice,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    {
      id: 'prod_greentea_500ml',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Veridian Green Tea 500ml',
      nameKm: 'តែបៃតងដប ៥០០មល',
      barcode: '8850123000202',
      category: 'Beverages',
      brand: 'Veridian',
      unit: 'bottle',
      costPrice: 0.45,
      sellPrice: 0.75,
      stockQty: 68,
      reorderLevel: 24,
      branchId: 'branch_main',
      expiryDate: in120Days,
      imageUrl: STORE_ASSETS.beverage,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    {
      id: 'prod_mango_kg',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Keo Romeat Mango',
      nameKm: 'ស្វាយកែវរមៀត',
      barcode: '8850123000303',
      category: 'Fresh Produce',
      brand: 'Kampot Farm',
      unit: 'kg',
      costPrice: 0.9,
      sellPrice: 1.5,
      stockQty: 8,
      reorderLevel: 12,
      branchId: 'branch_main',
      expiryDate: in14Days,
      imageUrl: STORE_ASSETS.produce,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    {
      id: 'prod_cooking_oil_1l',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Golden Cooking Oil 1L',
      nameKm: 'ប្រេងឆា ១លីត្រ',
      barcode: '8850123000404',
      category: 'Pantry & Oils',
      brand: 'Aurum',
      unit: 'bottle',
      costPrice: 1.85,
      sellPrice: 2.5,
      stockQty: 26,
      reorderLevel: 10,
      branchId: 'branch_main',
      expiryDate: in365Days,
      imageUrl: STORE_ASSETS.oil,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    {
      id: 'prod_water_case',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Pure Mineral Water Case (24)',
      nameKm: 'ទឹកបរិសុទ្ធ ១កេស (២៤ដប)',
      barcode: '8850123000505',
      category: 'Beverages',
      brand: 'AquaPura',
      unit: 'case',
      costPrice: 3.1,
      sellPrice: 4.25,
      stockQty: 18,
      reorderLevel: 10,
      branchId: 'branch_main',
      expiryDate: in365Days,
      imageUrl: STORE_ASSETS.beverage,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    {
      id: 'prod_soy_sauce',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Premium Soy Sauce 300ml',
      nameKm: 'ទឹកស៊ីអ៊ីវពិសេស',
      barcode: '8850123000606',
      category: 'Pantry & Oils',
      brand: 'Kikkoman',
      unit: 'bottle',
      costPrice: 1.1,
      sellPrice: 1.75,
      stockQty: 5,
      reorderLevel: 12,
      branchId: 'branch_main',
      expiryDate: in120Days,
      imageUrl: STORE_ASSETS.oil,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  ];
}

export function buildSeedSuppliers(ownerUid: string): Supplier[] {
  return [
    {
      id: 'sup_mekong',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Mekong Agro Distribution Co.',
      contactPerson: 'Sokha Chan',
      phone: '017 445 210',
      email: 'orders@mekongagro.kh',
      address: 'National Rd 5, Phnom Penh',
      payableBalance: 320,
      totalPurchased: 2450,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    {
      id: 'sup_bev_kh',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Cambodia Beverage Wholesale',
      contactPerson: 'Vannak Pich',
      phone: '092 331 998',
      email: 'sales@cambobev.kh',
      address: 'Chom Chao, Phnom Penh',
      payableBalance: 0,
      totalPurchased: 1890,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  ];
}

export function buildSeedCustomers(ownerUid: string): Customer[] {
  return [
    {
      id: 'cust_bopha',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Bopha Meas',
      phone: '012 776 341',
      address: 'Boeung Trabek, Phnom Penh',
      loyaltyPoints: 240,
      tier: 'Gold',
      debtBalance: 14.5,
      totalSpent: 482.0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    {
      id: 'cust_dara',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Dara Kem',
      phone: '089 554 112',
      address: 'Toul Kork, Phnom Penh',
      loyaltyPoints: 85,
      tier: 'Silver',
      debtBalance: 0,
      totalSpent: 165.5,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  ];
}

export function buildSeedPromotions(ownerUid: string): Promotion[] {
  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  return [
    {
      id: 'promo_khmer5',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Welcome Coupon 10% Off',
      type: 'coupon',
      code: 'PHSAR10',
      value: 10,
      minSpend: 10,
      startDate: today,
      endDate: nextMonth,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    {
      id: 'promo_b2g1',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      name: 'Buy 2 Get 1 Free (Tea & Beverages)',
      type: 'buy_x_get_y',
      value: 0,
      buyQty: 2,
      getQty: 1,
      startDate: today,
      endDate: nextMonth,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  ];
}

export function buildSeedExpenses(ownerUid: string): Expense[] {
  const today = new Date().toISOString().slice(0, 10);
  return [
    {
      id: 'exp_elec',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      category: 'Electricity',
      description: 'EDC Monthly Store Electricity',
      amount: 145,
      date: today,
      recordedBy: ownerUid,
      createdAt: serverTimestamp(),
    },
    {
      id: 'exp_rent',
      ownerId: ownerUid,
      staffUids: [ownerUid],
      category: 'Rent',
      description: 'Monthly Shopfront Rent',
      amount: 450,
      date: today,
      recordedBy: ownerUid,
      createdAt: serverTimestamp(),
    },
  ];
}
