export function formatRupees(v: string | undefined): string | undefined {
  if (!v || !/^\d{1,24}(\.\d{1,2})?$/.test(v)) return undefined;
  const [whole,decimal] = v.split('.');
  return '₹' + BigInt(whole).toLocaleString('en-IN') + (decimal && decimal !== '00' ? '.' + decimal.padEnd(2,'0') : '');
}
