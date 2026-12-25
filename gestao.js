/* Regras de controle das reservas. O banco de dados vai repetir o bloqueio de datas do lado do servidor. */
(function (alvo) {
  const dia = (s) => { const [a, m, d] = s.split('-').map(Number); return Date.UTC(a, m - 1, d) / 86400000; };

  function ocupa(r, regras, agora = new Date()) {
    if (r.status === 'confirmada' || r.status === 'bloqueio') return true;
    return r.status === 'pendente' && agora - new Date(r.criada) < regras.horasPendente * 3600e3;
  }

  /* A noite da saída fica livre: um sai de manhã, outro chega à tarde. */
  const cruzam = (a, b) => a.chegada < b.saida && b.chegada < a.saida;

  function conflito(lista, nova, regras, agora = new Date()) {
    return lista.find((r) => r.id !== nova.id
      && (r.espaco === nova.espaco || regras.sitioBloqueiaCabana)
      && ocupa(r, regras, agora)
      && cruzam(r, nova)) || null;
  }

  function minimoDe(chegada, regras) {
    const especial = regras.especiais.find((e) => chegada >= e.de && chegada <= e.ate);
    return especial ? especial.minimo : regras.minimoNoites;
  }

  function resumoMes(lista, mes, espaco) {
    const [a, m] = mes.split('-').map(Number);
    const dias = new Date(a, m, 0).getDate();
    const inicio = dia(`${mes}-01`);
    const fim = inicio + dias;
    const doEspaco = lista.filter((r) => r.espaco === espaco && r.status === 'confirmada');
    const noites = doEspaco.reduce((n, r) => n + Math.max(0, Math.min(dia(r.saida), fim) - Math.max(dia(r.chegada), inicio)), 0);
    const chegadas = doEspaco.filter((r) => r.chegada.startsWith(mes));
    const soma = (campo) => chegadas.reduce((t, r) => t + (Number(r[campo]) || 0), 0);
    return { noites, dias, ocupacao: Math.round((noites / dias) * 100), faturado: soma('valor') + chegadas.reduce((t, r) => t + consumoDe(r), 0), recebido: soma('pago') };
  }

  const mais = (s, n) => new Date((dia(s) + n) * 86400000).toISOString().slice(0, 10);

  /* Só dá para chegar se couber o mínimo de noites a partir daquele dia. */
  function podeChegar(lista, espaco, iso, hoje, regras, agora) {
    return iso >= hoje && !conflito(lista, { espaco, chegada: iso, saida: mais(iso, minimoDe(iso, regras)) }, regras, agora);
  }
  function podeSair(lista, espaco, chegada, iso, regras, agora) {
    return iso > chegada && dia(iso) - dia(chegada) >= minimoDe(chegada, regras)
      && !conflito(lista, { espaco, chegada, saida: iso }, regras, agora);
  }

  function cpfValido(texto) {
    const c = String(texto || '').replace(/\D/g, '');
    if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
    const digito = (n) => {
      let soma = 0;
      for (let i = 0; i < n; i++) soma += Number(c[i]) * (n + 1 - i);
      return ((soma * 10) % 11) % 10;
    };
    return digito(9) === Number(c[9]) && digito(10) === Number(c[10]);
  }
  const documentoValido = (r) => (r.estrangeiro ? String(r.documento || '').trim().length >= 5 : cpfValido(r.documento));

  /* Campos da ficha nacional de hóspedes (Portaria MTur 41/2025). */
  const FICHA = [['nome', 'nome completo'], ['documento', 'CPF válido'], ['nascimento', 'data de nascimento'], ['nacionalidade', 'nacionalidade'], ['sexo', 'sexo'],
    ['telefone', 'telefone'], ['email', 'e-mail'], ['cep', 'CEP'], ['logradouro', 'endereço'], ['numero', 'número'], ['bairro', 'bairro'], ['cidade', 'cidade'], ['uf', 'estado'],
    ['motivo', 'motivo da viagem'], ['transporte', 'meio de transporte'], ['origem', 'de onde vem']];
  const faltamFicha = (r) => FICHA.filter(([campo]) => (campo === 'documento' ? !documentoValido(r) : !String(r[campo] || '').trim()))
    .map(([campo, rotulo]) => (campo === 'documento' && r.estrangeiro ? 'passaporte' : rotulo));

  function menor(nascimento, chegada) {
    if (!nascimento) return false;
    return chegada < `${Number(nascimento.slice(0, 4)) + 18}${nascimento.slice(4)}`;
  }

  function impedimentoNota(r) {
    if (r.status !== 'confirmada') return 'Confirme a reserva antes de emitir a nota.';
    if (!String(r.nome || '').trim()) return 'Falta o nome do cliente.';
    if (!documentoValido(r)) return r.estrangeiro ? 'Falta o passaporte do cliente.' : 'Falta um CPF válido do cliente.';
    if (!(Number(r.valor) > 0)) return 'Falta o valor da reserva.';
    return '';
  }

  /* ---------- conta da estadia ---------- */
  const centavos = (v) => Math.round(v * 100) / 100;
  const consumoDe = (r) => centavos(((r.conta && r.conta.consumos) || []).reduce((t, c) => t + c.qtd * c.valor, 0));
  const totalDe = (r) => centavos((Number(r.valor) || 0) + consumoDe(r));
  const pendenteDe = (r) => Math.max(0, centavos(totalDe(r) - (Number(r.pago) || 0)));

  function receber(r, valor, forma, em) {
    if (!(valor > 0)) return r;
    const conta = r.conta || {};
    return { ...r, pago: centavos((Number(r.pago) || 0) + valor), conta: { ...conta, pagamentos: [...(conta.pagamentos || []), { valor: centavos(valor), forma, em }] } };
  }

  function etapaDe(r) {
    if (r.status !== 'confirmada') return r.status;
    if (r.conta && r.conta.checkout) return 'encerrada';
    return r.conta && r.conta.checkin ? 'hospedado' : 'a-chegar';
  }

  const lembretes = (lista, hoje) => ({
    chegadas: lista.filter((r) => etapaDe(r) === 'a-chegar' && r.chegada <= hoje && r.saida >= hoje),
    saidas: lista.filter((r) => etapaDe(r) === 'hospedado' && r.saida <= hoje)
  });

  /* mantém o que foi combinado e soma (ou tira) só a diferença de tabela entre as datas */
  function valorComNovasDatas(r, chegada, saida, regras) {
    const atual = Number(r.valor) || 0;
    if (r.espaco !== 'cabana') return atual;
    const R = (typeof require === 'function' && typeof module !== 'undefined') ? require('./reservas.js') : alvo.Reservas;
    const tabela = (de, ate) => R.estimar(de, ate, regras).cartao;
    return Math.max(0, centavos(atual + tabela(chegada, saida) - tabela(r.chegada, r.saida)));
  }

  const api = { consumoDe, totalDe, pendenteDe, receber, etapaDe, lembretes, valorComNovasDatas, cpfValido, documentoValido, faltamFicha, menor, impedimentoNota, ocupa, cruzam, conflito, minimoDe, resumoMes, podeChegar, podeSair };
  if (typeof module !== 'undefined') module.exports = api; else alvo.Gestao = api;
})(this);
