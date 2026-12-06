export const SHOP_NAME = 'Sarthi Sports Wear';
export const SHOP_NAME_UPPER = 'SARTHI SPORTS WEAR';
export const SALES_BILL_HEADER = 'Ph: 0762-0425141 | Mob: 9422107750 | Nagpur, Maharashtra';
export const MASTER_COPY_HEADER = 'Ph: 9422107750 | Mob: 7620425141 | Nagpur, Maharashtra';
export const GARAGE_COPY_HEADER = 'Ph: 7620425141 | Mob: 9422107750';

export const TIMEZONE = 'Asia/Kolkata';

export type ProductDef = {
  value: string;
  label: string;
  sizes: string[];
  patterns: string[];
  hasPrint?: boolean;
  isBag?: boolean;
  isBelt?: boolean;
  kidsAdults?: boolean;
};

function step(start: number, end: number, stepBy: number): string[] {
  const out: string[] = [];
  for (let v = start; v <= end; v += stepBy) out.push(String(v));
  return out;
}

function list(...vals: number[]): string[] {
  return vals.map(String);
}

export const PRODUCTS: ProductDef[] = [
  { value: 'tshirt', label: 'Tshirt', sizes: step(18, 46, 2), patterns: ['Round Neck', 'kollar', 'Plain Pippin', 'Double Pippin'], hasPrint: true },
  { value: 'tracksuit', label: 'Tracksuit', sizes: step(18, 46, 2), patterns: ['Plain', 'Single Pippin', 'Double Pippin'] },
  { value: 'halfpant', label: 'Halfpant', sizes: step(10, 30, 2), patterns: ['Plain', 'Lining', 'Check'] },
  { value: 'lower', label: 'Lower', sizes: step(18, 46, 2), patterns: ['Plain', 'Single Pippin', 'Double Pippin'] },
  { value: 'blazer', label: 'Blazer', sizes: step(26, 46, 2), patterns: ['Plain', 'Single Button', 'Double Button'] },
  { value: 'tunic', label: 'Tunic', sizes: step(20, 46, 2), patterns: ['Plain', 'Printed', 'Embroidered'] },
  { value: 'frock', label: 'Frock', sizes: step(20, 46, 2), patterns: ['Plain', 'Printed', 'Flared'] },
  { value: 'skirt', label: 'Skirt', sizes: step(10, 36, 2), patterns: ['Plain', 'Pleated', 'Wrap Around'] },
  { value: 'salwar_suit', label: 'Salwar Suit', sizes: step(32, 46, 2), patterns: ['Plain', 'Printed', 'Embroidered'] },
  { value: 'waist_coat', label: 'Waist Coat', sizes: step(26, 46, 2), patterns: ['Plain', 'Single Button', 'Double Button'] },
  { value: 'jacket', label: 'Jacket', sizes: step(18, 46, 2), patterns: ['Plain', 'Zipper', 'Button', 'Hooded'] },
  { value: 'tie', label: 'Tie', sizes: list(10, 12, 14, 16, 18, 20), patterns: ['Plain', 'Cross Lining', 'Work'] },
  { value: 'belt', label: 'Belt', sizes: [], patterns: [], isBelt: true },
  { value: 'socks', label: 'Socks', sizes: [0, 1, 2, 3, 4, 5, 6, 7].map(String).concat(['Free Size']), patterns: ['Plain', 'Two Strip', 'Name'] },
  { value: 'shoes', label: 'Shoes', sizes: [], patterns: ['Velcro', 'No Velcro'], kidsAdults: true },
  { value: 'bag', label: 'Bag', sizes: [], patterns: [], isBag: true },
];

export const SHOE_KIDS_SIZES: string[] = ['4', '5', '6', '7', '8', '9', '10', '11', '12', '13'];
export const SHOE_ADULT_SIZES: string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

export const COLORS = [
  '', 'Navy Blue', 'Black', 'Light Grey', 'Dark Grey', 'White', 'Red', 'Yellow', 'Blue',
  'Green', 'Samre', 'Sky Blue', 'Kiwi (Sea Green)', 'Maroon', 'Orange', 'Lemon', 'Multi Color', 'Custom',
];

export const FABRIC_SUGGESTIONS = ['P.P', 'H/C', 'Mpp', 'DT (Dot Net)', 'S.P', 'Metti', 'Peanut', 'Shirting', 'Suiting', 'Cotton', 'Dri-Fit'];
export const BAG_FABRIC_SUGGESTIONS = ['Leather', 'Rexine'];

export const PAYMENT_MODES = ['Cash', 'UPI', 'Card', 'Cheque', 'Advance', 'Online', 'NEFT/RTGS', 'Other'];

export const MASTER_PRODUCTS = [
  'T-Shirt', 'Tracksuit', 'Half Pant', 'Lower', 'Blazer', 'Tie', 'Belt', 'Socks',
  'Shoes', 'Bag', 'Tunic', 'Frock', 'Skirt', 'Salwar-Suit', 'Waist Coat', 'Jacket',
];

export const MASTER_PATTERNS: Record<string, string[]> = {
  'T-Shirt': ['Round Neck', 'Kollar', 'Plain Pippin', 'Double Pippin'],
  'Tracksuit': ['Plain', 'Single Pippin', 'Double Pippin'],
  'Half Pant': ['Plain', 'Lining', 'Check'],
  'Lower': ['Plain', 'Single Pippin', 'Double Pippin'],
  'Blazer': ['Plain'],
  'Tie': ['Plain', 'Cross Lining', 'Work'],
};

export const MASTER_COLORS = COLORS.filter((c) => c && c !== 'Custom');
export const MASTER_FABRICS = ['P.P', 'H/C', 'Mpp', 'DT (Dot Net)', 'S.P', 'Metti', 'Peanut', 'Shirting', 'Suiting', 'Fleece', 'Dri-Fit'];

export const RECEIPT_MODES = ['Cash', 'UPI', 'Card', 'Cheque', 'Online', 'NEFT/RTGS', 'Other'];

export function productDef(value: string): ProductDef | undefined {
  return PRODUCTS.find((p) => p.value === value);
}

export function productLabel(value: string): string {
  return productDef(value)?.label ?? value;
}

export function shoeSizes(kind: 'kids' | 'adults'): string[] {
  return kind === 'kids' ? SHOE_KIDS_SIZES : SHOE_ADULT_SIZES;

}
export const SHOP_MOBILE = 'Mob: 9422107750';