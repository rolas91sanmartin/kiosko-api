import test from 'node:test';
import assert from 'node:assert/strict';
import { SqlServerRepository } from '../src/kiosk/sql-server.repository';
import { buildBonusReceipt } from '../src/kiosk/escpos-receipt';

const employee = { code: '0123', payrollCode: 2, name: 'ANA' };
const row = { Cod_empleado: 123, cod_nomina: 2, AnoPagar: 2026, SalBaseAgui: 300,
  AguiCalculado: 280, ComplemAgui: 25, Adelanto: 10, DeudaAnoAnt: 2, EmbargoAlim: 3, Neto: 295, NetoRecibir: 290 };
function mock(available: boolean, rows: unknown[]) {
  const calls: string[] = [];
  const repo = new SqlServerRepository();
  const request = {
    input(key: string, _: unknown, value: unknown) {
      if (key === 'OpcionOperacion') assert.equal(value, 8);
      return this;
    },
    async execute(name: string) {
      calls.push(name);
      return { recordset: name === 'dbo.CalcAgui' ? rows : [
        { Empleado: 123, Nomina: 2, Ano: 2026, Disponible: available, Estado: available ? 'HISTORICO' : 'CALCULADO' }
      ] };
    }
  };
  Object.assign(repo, { connection: async () => ({ request: () => request }) });
  return { repo, calls };
}
test('no consulta CalcAgui si no está disponible o cambia el año', async () => {
  for (const available of [false, true]) {
    const { repo, calls } = mock(available, []);
    await assert.rejects(repo.bonusEnvelope(employee, available ? 2025 : 2026));
    assert.deepEqual(calls, ['dbo.KioskoDisponibilidadAguinaldo']);
  }
});
test('selecciona únicamente el histórico solicitado y conserva el neto', async () => {
  const { repo, calls } = mock(true, [{ ...row, Cod_empleado: 456 }, { ...row, cod_nomina: 1 }, { ...row, AnoPagar: 2025 }, row]);
  const result = await repo.bonusEnvelope(employee, 2026);
  assert.deepEqual(calls, ['dbo.KioskoDisponibilidadAguinaldo', 'dbo.CalcAgui']);
  assert.deepEqual(Object.fromEntries(result.items.map(item => [item.label, item.amount])), {
    'SALARIO BASE': 300, AGUINALDO: 280, COMPLEMENTO: 25, ADELANTO: 10,
    'DEUDA ANTERIOR': 2, EMBARGO: 3, 'NETO A RECIBIR': 290
  });
  const output = buildBonusReceipt(result, { columns: 42, cutPaper: true }).toString('latin1');
  assert.match(output, /EMPLEADO: 0123/);
  assert.match(output, /NETO A RECIBIR\s+290.00/);
});
test('rechaza registros ausentes, duplicados o sin importe neto', async () => {
  for (const rows of [[], [row, row], [{ ...row, NetoRecibir: null }]]) {
    await assert.rejects(mock(true, rows).repo.bonusEnvelope(employee, 2026));
  }
});
