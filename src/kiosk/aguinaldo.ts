import { ConflictException, NotFoundException } from '@nestjs/common';

type Row = Record<string, unknown>;
export function fields(row: Row) {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key.toLowerCase().replace(/_/g, ''), value]));
}

export function bonusReceipt(rows: Row[], employee: {code: string; payrollCode: number; name: string}, year: number) {
  const matches = rows.map(fields).filter(r => Number(r.codempleado) === Number(employee.code)
    && Number(r.codnomina) === employee.payrollCode && Number(r.anopagar) === year);
  if (!matches.length) throw new NotFoundException('No se encontró el aguinaldo del empleado.');
  if (matches.length !== 1) throw new ConflictException('Hay varios sobres de aguinaldo. Consulte a RRHH.');
  const row = matches[0];
  function value(key: string, optional = false) {
    const raw = row[key];
    if (optional && raw === null) return 0;
    if ((typeof raw !== 'number' && typeof raw !== 'string') || !String(raw).trim() || !Number.isFinite(Number(raw))) {
      throw new ConflictException('Dato de aguinaldo faltante o inválido: ' + key);
    }
    return Number(raw);
  }
  return {
    code: employee.code, name: employee.name.replace(/[\x00-\x1f]/g, ' ').trim(), year,
    items: [
      { label: 'SALARIO BASE', amount: value('salbaseagui') },
      { label: 'AGUINALDO', amount: value('aguicalculado') },
      { label: 'COMPLEMENTO', amount: value('complemagui', true) },
      { label: 'ADELANTO', amount: value('adelanto', true) },
      { label: 'DEUDA ANTERIOR', amount: value('deudaanoant', true) },
      { label: 'EMBARGO', amount: value('embargoalim', true) },
      { label: 'NETO A RECIBIR', amount: value('netorecibir') }
    ]
  };
}
export type BonusReceipt = ReturnType<typeof bonusReceipt>;
