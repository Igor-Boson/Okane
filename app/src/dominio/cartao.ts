import { dataNoMes, diasEntre, diasNoMes, mesDe, somarDias, somarMeses } from './datas';
import { parcelasDoMes } from './orcamento';
import type { Centavos, Dados, DataISO, Gasto, MesISO } from './tipos';

/**
 * Cartão de crédito (um só). A compra no crédito conta na semana em que foi feita, igual débito;
 * aqui só se soma o que vai cair em cada fatura, pra você saber quanto do saldo da conta já é do cartão.
 */

/** Dia em que a fatura fecha num mês. Dia 29, 30 ou 31 vira o último dia nos meses mais curtos. */
export function fechamentoNoMes(mes: MesISO, dia: number): DataISO {
  return dataNoMes(mes, Math.min(Math.max(1, Math.round(dia)), diasNoMes(mes)));
}

/** Fechamento da fatura em que cai uma compra. Compra feita no dia do fechamento já vai pra fatura seguinte. */
export function fechamentoDaFatura(data: DataISO, dia: number): DataISO {
  const f = fechamentoNoMes(mesDe(data), dia);
  return data < f ? f : fechamentoNoMes(somarMeses(mesDe(data), 1), dia);
}

/** Uma fatura vai sendo paga uns 10 dias depois de fechar: é o mês do plano em que as parcelas dela contam. */
export const mesDePagamento = (fecha: DataISO): MesISO => mesDe(somarDias(fecha, 10));

export interface Fatura {
  /** Primeiro dia de compras que entram (o fechamento anterior). */
  de: DataISO;
  /** Dia em que fecha (compras desse dia já vão pra próxima). */
  fecha: DataISO;
  mesPagamento: MesISO;
  compras: Gasto[];
  totalCompras: Centavos;
  parcelas: { id: string; nome: string; valor: Centavos; numero: number; total: number }[];
  totalParcelas: Centavos;
  total: Centavos;
}

export function faturaQueFecha(dados: Pick<Dados, 'gastos' | 'parcelas'>, fecha: DataISO, dia: number): Fatura {
  const de = fechamentoNoMes(somarMeses(mesDe(fecha), -1), dia);
  const compras = dados.gastos
    .filter(g => g.credito && g.data >= de && g.data < fecha)
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.criadoEm - a.criadoEm));
  const mesPagamento = mesDePagamento(fecha);
  const parcelas = parcelasDoMes(dados, mesPagamento).map(p => ({ id: p.parcela.id, nome: p.parcela.nome, valor: p.parcela.valor, numero: p.numero, total: p.parcela.total }));
  const totalCompras = compras.reduce((s, g) => s + g.valor, 0);
  const totalParcelas = parcelas.reduce((s, p) => s + p.valor, 0);
  return { de, fecha, mesPagamento, compras, totalCompras, parcelas, totalParcelas, total: totalCompras + totalParcelas };
}

/** Fatura de uma compra (pra mostrar na hora de registrar). */
export function faturaDaCompra(dados: Pick<Dados, 'gastos' | 'parcelas'>, data: DataISO, dia: number): Fatura {
  return faturaQueFecha(dados, fechamentoDaFatura(data, dia), dia);
}

/**
 * A fatura aberta (onde caem as compras de hoje) e, até 10 dias depois de fechar, a que acabou de fechar.
 * Uma fatura cujo ciclo começou antes do primeiro dia de uso tem compras que o app não viu:
 * a aberta vem marcada como parcial, e a fechada nessa situação não aparece (o número enganaria).
 */
export function faturasAtuais(dados: Pick<Dados, 'gastos' | 'parcelas'>, hoje: DataISO, dia: number, inicio: DataISO = hoje): { aberta: Fatura & { parcial: boolean }; fechada: Fatura | null } {
  const aberta = faturaDaCompra(dados, hoje, dia);
  const anterior = diasEntre(aberta.de, hoje) < 10 ? faturaQueFecha(dados, aberta.de, dia) : null;
  return { aberta: { ...aberta, parcial: inicio > aberta.de }, fechada: anterior && inicio <= anterior.de ? anterior : null };
}
