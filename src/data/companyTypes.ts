// Partial mapping from ASI instructions, FIU-IND manual and NCLT order.
// Historical labels may differ across documents. See SOURCES.md.
export const COMPANY_TYPES: Readonly<Record<string, string>> = {
  PTC: 'Private limited company',
  PLC: 'Public limited company',
  OPC: 'One person company',
  GOI: 'Central government company',
  SGC: 'State government company',
  FTC: 'Private limited subsidiary of a foreign company',
  ULL: 'Public company with unlimited liability',
  ULT: 'Private company with unlimited liability',
  GAP: 'Public guarantee and association company',
  GAT: 'Private guarantee and association company',
  NPL: 'Not-for-profit licensed company',
};
