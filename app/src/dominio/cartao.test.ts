import { describe, expect, it } from 'vitest';
import { faturaDaCompra, faturasAtuais, fechamentoDaFatura, fechamentoNoMes, mesDePagamento } from './cartao';
import type { Dados, Gasto } from './tipos';

let seq = 0;
const g = (data: string, reais: number, credito = true): Gasto => ({
  id: 'c' + seq++, data, valor: reais * 100, descricao: 'x', categoriaId: 'fora', valeu: null, criadoEm: seq, ...(credito ? { credito: true } : {}),
});

const dados = (gastos: Gasto[]): Pick<Dados, 'gastos' | 'parcelas'> => ({
  gastos,
  parcelas: [{ id: 'p1', nome: 'Notebook', valor: 20000, primeiroMes: '2026-09', total: 10 }],
});

describe('cartão de crédito', () => {
  it('fechamento no fim do mês respeita meses curtos', () => {
    expect(fechamentoNoMes('2026-12', 29)).toBe('2026-12-29');
    expect(fechamentoNoMes('2027-02', 29)).toBe('2027-02-28');
    expect(fechamentoNoMes('2027-02', 31)).toBe('2027-02-28');
    expect(fechamentoNoMes('2027-04', 31)).toBe('2027-04-30');
  });

  it('compra no dia do fechamento já vai pra fatura seguinte', () => {
    expect(fechamentoDaFatura('2026-12-28', 29)).toBe('2026-12-29');
    expect(fechamentoDaFatura('2026-12-29', 29)).toBe('2027-01-29');
    expect(fechamentoDaFatura('2026-12-30', 29)).toBe('2027-01-29');
    expect(fechamentoDaFatura('2027-02-28', 29)).toBe('2027-03-29');
  });

  it('fatura paga uns 10 dias depois de fechar', () => {
    expect(mesDePagamento('2026-12-29')).toBe('2027-01');
    expect(mesDePagamento('2027-01-05')).toBe('2027-01');
  });

  it('soma só as compras no crédito do ciclo, mais as parcelas do mês em que a fatura é paga', () => {
    const d = dados([g('2026-11-28', 50), g('2026-11-29', 30), g('2026-12-07', 45), g('2026-12-07', 99, false), g('2026-12-29', 70)]);
    const f = faturaDaCompra(d, '2026-12-07', 29);
    expect(f.de).toBe('2026-11-29');
    expect(f.fecha).toBe('2026-12-29');
    expect(f.compras.map(c => c.valor)).toEqual([4500, 3000]);
    expect(f.totalCompras).toBe(7500);
    // paga em janeiro: Notebook começou em setembro, está na parcela 5/10
    expect(f.parcelas).toEqual([{ id: 'p1', nome: 'Notebook', valor: 20000, numero: 5, total: 10 }]);
    expect(f.total).toBe(27500);
  });

  it('mostra a fatura que acabou de fechar por 10 dias', () => {
    const d = dados([g('2026-12-20', 100), g('2026-12-30', 40)]);
    const a = faturasAtuais(d, '2027-01-02', 29, '2026-11-01');
    expect(a.aberta.fecha).toBe('2027-01-29');
    expect(a.aberta.totalCompras).toBe(4000);
    expect(a.fechada?.fecha).toBe('2026-12-29');
    expect(a.fechada?.totalCompras).toBe(10000);
    expect(faturasAtuais(d, '2027-01-08', 29).fechada).toBeNull();
    expect(faturasAtuais(d, '2026-12-15', 29, '2026-11-01').fechada).toBeNull();
  });

  it('não mostra número de fatura com compras de antes de você usar o app', () => {
    const d = dados([g('2026-12-07', 45)]);
    const a = faturasAtuais(d, '2026-12-07', 29, '2026-11-25');
    expect(a.aberta.parcial).toBe(false); // ciclo 29/11 a 28/12, começou depois do início
    expect(a.fechada).toBeNull(); // a de 29/11 tem compras de outubro e novembro que o app não viu
    expect(faturasAtuais(d, '2026-12-07', 29, '2026-12-01').aberta.parcial).toBe(true);
  });
});
