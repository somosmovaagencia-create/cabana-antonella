/* Regras do pedido de reserva. O backend vai entrar em cima deste arquivo. */
(function (alvo) {
  const dois = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
  const data = (s) => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
  const br = (s) => s.split('-').reverse().join('/');

  const hojeISO = (agora = new Date()) => iso(agora);
  const somarDias = (s, n) => { const d = data(s); d.setDate(d.getDate() + n); return iso(d); };
  const noites = (chegada, saida) => Math.round((data(saida) - data(chegada)) / 86400000);

  /* Feriados nacionais, o da Bahia (2 de julho) e a Sexta-feira Santa. */
  const FIXOS = ['01-01', '04-21', '05-01', '07-02', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
  function sextaSanta(ano) {
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
    const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    return somarDias(`${ano}-${dois(mes)}-${dois(dia)}`, -2);
  }
  const diaCheio = (s) => [0, 5, 6].includes(data(s).getDay()) || FIXOS.includes(s.slice(5)) || s === sextaSanta(Number(s.slice(0, 4)));

  /* A primeira noite é cheia; das seguintes sai o desconto. No Pix os descontos se somam. */
  function estimar(chegada, saida, p) {
    const total = noites(chegada, saida);
    let cartao = 0, pix = 0;
    for (let i = 0; i < total; i++) {
      const preco = diaCheio(somarDias(chegada, i)) ? p.fimDeSemana : p.semana;
      const desconto = i > 0 ? p.descontoAposPrimeira : 0;
      cartao += preco * (1 - desconto);
      pix += preco * (1 - desconto - p.descontoPix);
    }
    const centavos = (v) => Math.round(v * 100) / 100;
    return { noites: total, cartao: centavos(cartao), pix: centavos(pix) };
  }

  const limiteISO = (hoje) => { const d = data(hoje); d.setMonth(d.getMonth() + 18); return iso(d); };

  function validar(p, hoje = hojeISO()) {
    if (!p.chegada) return 'Escolha o dia da chegada.';
    if (!p.saida) return 'Escolha o dia da saída.';
    if (p.chegada < hoje) return 'Essa data de chegada já passou.';
    if (p.saida <= p.chegada) return 'A saída precisa ser depois da chegada.';
    if (p.saida.length > 10 || p.saida > limiteISO(hoje)) return 'Só aceitamos pedidos para os próximos 18 meses.';
    return '';
  }

  function mensagem(p) {
    const n = noites(p.chegada, p.saida);
    return [
      'Olá! Vim pelo site e quero reservar.',
      '',
      `Espaço: ${p.espaco}`,
      `Chegada: ${br(p.chegada)}`,
      `Saída: ${br(p.saida)} (${n} ${n === 1 ? 'noite' : 'noites'})`,
      `Hóspedes: ${p.hospedes}`,
      p.nome ? `Nome: ${p.nome}` : null,
      p.telefone ? `WhatsApp: ${p.telefone}` : null,
      p.documento ? `CPF: ${p.documento}` : null,
      p.valor ? `Valor no site: ${p.valor}` : null,
      '',
      'Essas datas estão livres?'
    ].filter((l) => l !== null).join('\n');
  }

  const linkWhatsApp = (numero, texto) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;

  const api = { hojeISO, somarDias, limiteISO, noites, validar, mensagem, linkWhatsApp, estimar };
  if (typeof module !== 'undefined') module.exports = api; else alvo.Reservas = api;
})(this);
