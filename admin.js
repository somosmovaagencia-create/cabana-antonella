(function () {
  const S = window.SITIO;
  const R = window.Reservas;
  const G = window.Gestao;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const NOMES = { cabana: 'Cabana', sitio: 'Sítio' };
  const SITUACAO = { pendente: 'Pendente', confirmada: 'Confirmada', cancelada: 'Cancelada', bloqueio: 'Bloqueado', expirada: 'Expirada' };

  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }
  const reais = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const br = (s) => s.split('-').reverse().slice(0, 2).join('/');
  const noitesTexto = (r) => { const n = R.noites(r.chegada, r.saida); return `${n} ${n === 1 ? 'noite' : 'noites'}`; };
  const hoje = R.hojeISO();

  const B = window.Banco;
  let banco = B.real ? { regras: B.ler().regras, reservas: [] } : B.ler();
  const FALHAS = {
    datas_ocupadas: 'Essas datas já estão ocupadas.',
    sem_conexao: 'Sem conexão. Nada foi salvo.',
    sem_permissao: 'Este usuário não tem permissão de administrador.',
    'Invalid login credentials': 'E-mail ou senha não conferem.'
  };
  const explicar = (e) => FALHAS[e.message] || 'Não deu certo. Tente de novo.';

  /* toda gravação passa por aqui: grava, busca de novo e redesenha */
  async function aplicar(acao, sucesso, mostrarErro = avisar) {
    try {
      await acao();
      banco = await B.carregarAdmin();
    } catch (e) {
      if (e.message === 'sem_login') return pedirLogin();
      mostrarErro(explicar(e));
      return false;
    }
    desenhar();
    if (sucesso) avisar(sucesso);
    return true;
  }

  const situacaoDe = (r) => (r.status === 'pendente' && !G.ocupa(r, banco.regras) ? 'expirada' : r.status);
  const ordenar = (a, b) => a.chegada.localeCompare(b.chegada);

  let temporizador;
  function avisar(texto) {
    $('#aviso').textContent = texto;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { $('#aviso').textContent = ''; }, 3500);
  }

  /* ---------- conta da estadia ---------- */
  const conta = window.Conta({ el, reais, br, noitesTexto, hoje, avisar, lerBanco: () => banco,
    gravar: (r, mensagem, mostrarErro) => aplicar(() => B.salvar(r), mensagem, mostrarErro) });
  const ETAPAS = { hospedado: 'Hospedado', encerrada: 'Encerrada' };

  /* ---------- linha de reserva ---------- */
  function linha(r, extras = []) {
    const li = el('li');
    const abrir = el('button', 'linha');
    abrir.type = 'button';
    const data = el('span', 'data', br(r.chegada));
    data.append(el('small', '', `até ${br(r.saida)}`));
    const meio = el('span', 'quem');
    meio.append(el('strong', '', r.nome || 'Sem nome'), el('small', '', `${NOMES[r.espaco]} · ${noitesTexto(r)}${r.valor ? ' · ' + reais(r.valor) : ''}`));
    const etapa = G.etapaDe(r);
    abrir.append(data, meio, el('span', `st ${situacaoDe(r)}`, ETAPAS[etapa] || SITUACAO[situacaoDe(r)]));
    if (r.status === 'confirmada' && G.pendenteDe(r)) meio.append(el('small', 'devendo', `Falta receber ${reais(G.pendenteDe(r))}`));
    const acoes = conta.acoes(r);
    if (acoes.length) { const d = el('div', 'decidir'); d.append(...acoes); extras = [...extras, d]; }
    abrir.addEventListener('click', () => abrirFicha(r));
    li.append(abrir, ...extras);
    return li;
  }
  function preencher(alvo, itens, vazio) {
    alvo.replaceChildren(...(itens.length ? itens : [el('li', 'vazio', vazio)]));
  }

  /* ---------- início ---------- */
  function mudarSituacao(r, status) {
    return aplicar(() => B.salvar({ ...r, status }), 'Pedido recusado. A data ficou livre.');
  }

  function desenharLembretes() {
    const { chegadas, saidas } = G.lembretes(banco.reservas, hoje);
    const aviso = (r, texto, rotulo, modo) => {
      const li = el('li');
      const b = el('button', 'botao pequeno', rotulo);
      b.type = 'button';
      b.addEventListener('click', () => conta.abrir(r, modo));
      li.append(el('span', '', `${texto}: ${r.nome || 'Sem nome'} (${NOMES[r.espaco]})${G.pendenteDe(r) ? ` · falta receber ${reais(G.pendenteDe(r))}` : ''}`), b);
      return li;
    };
    const itens = [
      ...chegadas.map((r) => aviso(r, r.chegada === hoje ? 'Check-in hoje' : `Check-in atrasado, era ${br(r.chegada)}`, 'Fazer check-in', 'checkin')),
      ...saidas.map((r) => aviso(r, r.saida === hoje ? 'Check-out hoje' : `Check-out atrasado, era ${br(r.saida)}`, 'Fazer check-out', 'checkout'))
    ];
    $('#lembretes').replaceChildren(...itens);
    $('#lembretes').hidden = !itens.length;
  }

  function desenharInicio() {
    const mes = hoje.slice(0, 7);
    const cabana = G.resumoMes(banco.reservas, mes, 'cabana');
    const sitio = G.resumoMes(banco.reservas, mes, 'sitio');
    const pendentes = banco.reservas.filter((r) => situacaoDe(r) === 'pendente').sort(ordenar);
    const aReceber = banco.reservas.filter((r) => r.status === 'confirmada' && (r.saida >= hoje || r.conta?.checkin)).reduce((t, r) => t + G.pendenteDe(r), 0);
    desenharLembretes();
    $('#numeros').replaceChildren(...[
      ['Pedidos pendentes', String(pendentes.length), 'esperando o sinal'],
      ['Ocupação da cabana', `${cabana.ocupacao}%`, `${cabana.noites} de ${cabana.dias} noites no mês`],
      ['Faturamento do mês', reais(cabana.faturado + sitio.faturado), `${reais(cabana.recebido + sitio.recebido)} já recebidos`],
      ['A receber', reais(aReceber), 'de reservas confirmadas']
    ].map(([rotulo, valor, nota]) => {
      const c = el('div', 'numero');
      c.append(el('span', '', rotulo), el('strong', '', valor), el('small', '', nota));
      return c;
    }));

    preencher($('#pendentes'), pendentes.map((r) => {
      const botoes = el('div', 'decidir');
      const sim = el('button', 'botao pequeno', 'Confirmar');
      const nao = el('button', 'botao pequeno claro', 'Recusar');
      sim.type = nao.type = 'button';
      sim.addEventListener('click', () => conta.abrir(r, 'confirmar'));
      nao.addEventListener('click', () => mudarSituacao(r, 'cancelada'));
      botoes.append(sim, nao);
      return linha(r, [botoes]);
    }), 'Nenhum pedido esperando. Tudo em dia.');

    preencher($('#agenda'), banco.reservas.filter((r) => r.status === 'confirmada' && r.saida >= hoje).sort(ordenar).slice(0, 6).map((r) => {
      const quando = r.chegada === hoje ? 'Chega hoje' : r.saida === hoje ? 'Sai hoje' : r.chegada < hoje ? 'Hospedado agora' : null;
      return linha(r, quando ? [el('p', 'quando', quando)] : []);
    }), 'Nenhuma reserva confirmada pela frente.');
  }

  /* ---------- calendário ---------- */
  let mesAtual = hoje.slice(0, 7);
  let espacoCal = 'cabana';
  function segmento(alvo, opcoes, atual, escolher) {
    alvo.replaceChildren(...opcoes.map(([valor, rotulo]) => {
      const b = el('button', '', rotulo);
      b.type = 'button';
      b.setAttribute('aria-pressed', valor === atual);
      b.addEventListener('click', () => escolher(valor));
      return b;
    }));
  }
  const andarMes = (n) => {
    const [a, m] = mesAtual.split('-').map(Number);
    mesAtual = R.hojeISO(new Date(a, m - 1 + n, 1)).slice(0, 7);
    desenharCalendario();
  };

  function desenharCalendario() {
    segmento($('#cal-espaco'), [['cabana', 'Cabana'], ['sitio', 'Sítio']], espacoCal, (v) => { espacoCal = v; desenharCalendario(); });
    const [a, m] = mesAtual.split('-').map(Number);
    $('#mes-nome').textContent = new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const celulas = [];
    for (let i = 0; i < new Date(a, m - 1, 1).getDay(); i++) celulas.push(el('span'));
    for (let d = 1; d <= new Date(a, m, 0).getDate(); d++) {
      const iso = `${mesAtual}-${String(d).padStart(2, '0')}`;
      const noite = { espaco: espacoCal, chegada: iso, saida: R.somarDias(iso, 1) };
      const reserva = G.conflito(banco.reservas, noite, banco.regras);
      const outro = reserva && reserva.espaco !== espacoCal;
      const b = el('button', `dia ${reserva ? (outro ? 'outro' : reserva.status) : 'livre'}${iso === hoje ? ' hoje' : ''}${iso < hoje ? ' passado' : ''}`);
      b.type = 'button';
      b.append(el('b', '', String(d)));
      const especial = banco.regras.especiais.find((e) => iso >= e.de && iso <= e.ate);
      if (reserva) b.append(el('span', '', outro ? NOMES[reserva.espaco] : reserva.nome));
      else if (especial) b.append(el('em', '', especial.nome));
      b.setAttribute('aria-label', `${br(iso)}: ${reserva ? `${SITUACAO[reserva.status]}, ${reserva.nome}` : 'livre'}`);
      b.addEventListener('click', () => (reserva ? abrirFicha(reserva) : abrirFicha({ espaco: espacoCal, status: 'pendente', chegada: iso, saida: R.somarDias(iso, G.minimoDe(iso, banco.regras)) })));
      celulas.push(b);
    }
    $('#dias').replaceChildren(...celulas);
  }
  $('#mes-antes').addEventListener('click', () => andarMes(-1));
  $('#mes-depois').addEventListener('click', () => andarMes(1));

  /* ---------- lista ---------- */
  let filtro = 'proximas';
  function desenharReservas() {
    segmento($('#filtro'), [['proximas', 'Próximas'], ['pendente', 'Pendentes'], ['passadas', 'Passadas'], ['cancelada', 'Canceladas']], filtro, (v) => { filtro = v; desenharReservas(); });
    const termo = $('#busca').value.trim().toLowerCase();
    const lista = banco.reservas.filter((r) => {
      if (termo && !`${r.nome} ${r.telefone}`.toLowerCase().includes(termo)) return false;
      const s = situacaoDe(r);
      if (filtro === 'cancelada') return s === 'cancelada' || s === 'expirada';
      if (filtro === 'pendente') return s === 'pendente';
      if (s === 'cancelada' || s === 'expirada') return false;
      return filtro === 'passadas' ? r.saida < hoje : r.saida >= hoje;
    }).sort(ordenar);
    preencher($('#todas'), lista.map((r) => linha(r)), 'Nenhuma reserva aqui.');
  }
  $('#busca').addEventListener('input', desenharReservas);

  /* ---------- ficha ---------- */
  const ficha = $('#ficha');
  const form = $('#form-reserva');
  let editando = null;

  const HOSPEDE = ['documento', 'nascimento', 'nacionalidade', 'sexo', 'email', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'motivo', 'transporte', 'origem', 'destino', 'placa', 'menores'];
  const lerFicha = () => ({
    ...editando,
    ...Object.fromEntries(HOSPEDE.map((c) => [c, form[c].value.trim()])),
    estrangeiro: form.estrangeiro.checked,
    espaco: form.espaco.value,
    status: editando.status === 'bloqueio' ? 'bloqueio' : form.status.value,
    chegada: form.chegada.value,
    saida: form.saida.value,
    nome: form.nome.value.trim() || (editando.status === 'bloqueio' ? editando.nome : ''),
    telefone: form.telefone.value.trim(),
    valor: Number(form.valor.value) || 0,
    pago: Number(form.pago.value) || 0,
    obs: form.obs.value.trim()
  });

  function atualizarDica() {
    const r = lerFicha();
    const datas = r.chegada && r.saida && r.saida > r.chegada;
    let dica = '';
    if (datas && r.status !== 'bloqueio') {
      dica = noitesTexto(r);
      if (r.espaco === 'cabana') {
        const v = R.estimar(r.chegada, r.saida, banco.regras);
        dica += ` · tabela: ${reais(v.cartao)} no cartão, ${reais(v.pix)} no Pix`;
      }
      if (r.valor) dica += ` · falta receber ${reais(G.pendenteDe(r))}`;
    }
    $('#dica').textContent = dica;
    const faltam = G.faltamFicha(r);
    $('#faltam').textContent = faltam.length ? `faltam ${faltam.length}` : 'completa';
    $('#faltam').title = faltam.join(', ');
    $('#alerta').textContent = G.menor(r.nascimento, r.chegada) || Number(r.menores) > 0
      ? 'Há menor de idade: só hospede com os pais ou responsável, ou com autorização escrita.' : '';
    $('#emitir').textContent = r.nota ? 'Copiar dados da nota' : 'Emitir NF';
    $('#nota-estado').textContent = r.nota ? 'Nota preparada, ainda não emitida: falta ligar o XML Rápido.' : '';
    const fone = r.telefone.replace(/\D/g, '');
    const chamar = $('#chamar');
    if (fone.length >= 10 && datas) {
      chamar.href = R.linkWhatsApp(`55${fone}`, `Olá, ${r.nome.split(' ')[0]}! Aqui é da Cabana Antonella, sobre a sua reserva de ${br(r.chegada)} a ${br(r.saida)}.`);
      chamar.removeAttribute('aria-disabled');
    } else {
      chamar.removeAttribute('href');
      chamar.setAttribute('aria-disabled', 'true');
    }
  }

  function abrirFicha(r) {
    editando = { nome: '', telefone: '', valor: '', pago: '', obs: '', ...r };
    const bloqueio = editando.status === 'bloqueio';
    ['espaco', 'chegada', 'saida', 'nome', 'telefone', 'valor', 'pago', 'obs', ...HOSPEDE].forEach((c) => { form[c].value = editando[c] ?? ''; });
    form.estrangeiro.checked = !!editando.estrangeiro;
    /* com pagamentos registrados, o recebido só muda pela conta */
    form.pago.readOnly = !!editando.conta?.pagamentos?.length;
    $('.hospede', form).open = false;
    if (!bloqueio) form.status.value = editando.status;
    $$('.so-reserva', form).forEach((e) => { e.hidden = bloqueio; });
    $('#ficha-titulo').textContent = bloqueio ? (r.id ? 'Datas bloqueadas' : 'Bloquear datas') : (r.id ? 'Reserva' : 'Nova reserva');
    $('#excluir').hidden = !r.id;
    $('#excluir').textContent = bloqueio ? 'Liberar datas' : 'Excluir';
    $('#excluir').dataset.certeza = '';
    $('.erro', form).textContent = '';
    atualizarDica();
    ficha.showModal();
  }

  /* Ponto de ligação com o XML Rápido: por enquanto só separa os dados da venda, sem emitir nada. */
  const dadosDaNota = (r) => ({
    tomador: { nome: r.nome, [r.estrangeiro ? 'passaporte' : 'cpf']: r.documento, email: r.email, telefone: r.telefone,
      endereco: { cep: r.cep, logradouro: r.logradouro, numero: r.numero, complemento: r.complemento, bairro: r.bairro, cidade: r.cidade, uf: r.uf } },
    servico: { descricao: `Hospedagem (${NOMES[r.espaco]}) de ${br(r.chegada)} a ${br(r.saida)}, ${noitesTexto(r)}`, valor: r.valor },
    consumo: r.conta?.consumos || [],
    total: G.totalDe(r),
    reserva: r.id
  });
  $('#emitir').addEventListener('click', async () => {
    const r = lerFicha();
    const erro = (texto) => { $('.erro', form).textContent = texto; };
    erro('');
    if (!r.id) return erro('Salve a reserva antes de emitir a nota.');
    const salva = banco.reservas.find((x) => x.id === r.id);
    const impede = G.impedimentoNota(r);
    if (impede) { if (impede.includes('CPF') || impede.includes('passaporte')) $('.hospede', form).open = true; return erro(impede); }
    if (r.nota) {
      navigator.clipboard.writeText(JSON.stringify(dadosDaNota(r), null, 2)).then(() => avisar('Dados copiados.'), () => erro('Não consegui copiar.'));
      return;
    }
    const nota = { status: 'preparada', em: new Date().toISOString() };
    if (await aplicar(() => B.salvar({ ...salva, ...r, nota }), '', erro)) {
      editando = { ...banco.reservas.find((x) => x.id === r.id) };
      atualizarDica();
    }
  });

  form.addEventListener('input', atualizarDica);
  form.addEventListener('change', atualizarDica);
  $('.fechar', form).addEventListener('click', () => ficha.close());

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const r = lerFicha();
    const erro = (texto) => { $('.erro', form).textContent = texto; };
    if (!r.chegada || !r.saida || r.saida <= r.chegada) return erro('Escolha a chegada e uma saída depois dela.');
    if (r.status !== 'bloqueio' && !r.nome) return erro('Escreva o nome do cliente.');
    if (r.documento && !r.estrangeiro && !G.cpfValido(r.documento)) { $('.hospede', form).open = true; return erro('CPF inválido.'); }
    if (r.status !== 'cancelada') {
      const outra = G.conflito(banco.reservas, r, banco.regras);
      if (outra) return erro(`Datas ocupadas: ${NOMES[outra.espaco]}, ${br(outra.chegada)} a ${br(outra.saida)} (${outra.nome}).`);
    }
    /* o mínimo de noites vale para pedidos novos; uma reserva já existente continua editável */
    const minimo = G.minimoDe(r.chegada, banco.regras);
    if (!r.id && r.status !== 'bloqueio' && R.noites(r.chegada, r.saida) < minimo) return erro(`Nessa data o mínimo é de ${minimo} noites.`);
    if (r.status === 'confirmada' && editando.status !== 'confirmada') { ficha.close(); return conta.abrir(r, 'confirmar'); }
    if (await aplicar(() => B.salvar(r), 'Salvo.', erro)) ficha.close();
  });

  $('#excluir').addEventListener('click', async (ev) => {
    const botao = ev.currentTarget;
    if (!botao.dataset.certeza) { botao.dataset.certeza = '1'; botao.textContent = 'Toque de novo para apagar'; return; }
    if (await aplicar(() => B.excluir(editando.id), 'Apagado.', (t) => { $('.erro', form).textContent = t; })) ficha.close();
  });

  const amanha = R.somarDias(hoje, 1);
  $('#nova').addEventListener('click', () => abrirFicha({ espaco: 'cabana', status: 'pendente', chegada: hoje, saida: amanha }));
  $('#bloquear').addEventListener('click', () => abrirFicha({ espaco: 'cabana', status: 'bloqueio', nome: 'Bloqueio', chegada: hoje, saida: amanha }));

  /* ---------- preços e regras ---------- */
  const regrasForm = $('#form-regras');
  let especiais = [];
  const PORCENTO = ['descontoAposPrimeira', 'descontoPix'];
  const NUMEROS = ['semana', 'fimDeSemana', 'descontoAposPrimeira', 'descontoPix', 'minimoNoites', 'horasPendente'];

  function desenharEspeciais() {
    preencher($('#especiais'), especiais.map((e, i) => {
      const li = el('li', 'especial');
      const tirar = el('button', 'botao pequeno claro', 'Remover');
      tirar.type = 'button';
      tirar.addEventListener('click', () => { especiais.splice(i, 1); desenharEspeciais(); avisar('Toque em Salvar para valer.'); });
      li.append(el('strong', '', e.nome), el('span', '', `${br(e.de)} a ${br(e.ate)} · mínimo ${e.minimo} ${e.minimo === 1 ? 'noite' : 'noites'}`), tirar);
      return li;
    }), 'Nenhuma data especial.');
  }
  function desenharRegras() {
    NUMEROS.forEach((c) => { regrasForm[c].value = PORCENTO.includes(c) ? Math.round(banco.regras[c] * 100) : banco.regras[c]; });
    regrasForm.sitioBloqueiaCabana.checked = banco.regras.sitioBloqueiaCabana;
    especiais = banco.regras.especiais.map((e) => ({ ...e }));
    desenharEspeciais();
  }
  $('#add-especial').addEventListener('click', () => {
    const { eNome, eDe, eAte, eMinimo } = regrasForm;
    if (!eNome.value.trim() || !eDe.value || !eAte.value || eAte.value < eDe.value) return avisar('Preencha nome e um período válido.');
    especiais.push({ nome: eNome.value.trim(), de: eDe.value, ate: eAte.value, minimo: Math.max(1, Number(eMinimo.value) || 1) });
    eNome.value = eDe.value = eAte.value = '';
    desenharEspeciais();
    avisar('Toque em Salvar para valer.');
  });
  regrasForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const invalido = NUMEROS.some((c) => regrasForm[c].value === '' || !regrasForm[c].checkValidity());
    if (invalido) return avisar('Confira os números: há campo vazio ou fora do limite.');
    const regras = { ...banco.regras, sitioBloqueiaCabana: regrasForm.sitioBloqueiaCabana.checked, especiais };
    NUMEROS.forEach((c) => { regras[c] = Number(regrasForm[c].value) / (PORCENTO.includes(c) ? 100 : 1); });
    await aplicar(() => B.salvarRegras(regras), 'Preços e regras salvos.');
  });

  /* ---------- navegação ---------- */
  const TITULOS = { inicio: 'Início', calendario: 'Calendário', reservas: 'Reservas', precos: 'Preços e regras' };
  let tela = TITULOS[location.hash.slice(1)] ? location.hash.slice(1) : 'inicio';
  function desenhar() {
    $('#titulo').textContent = TITULOS[tela];
    $$('[data-painel]').forEach((p) => { p.hidden = p.dataset.painel !== tela; });
    $$('[data-tela]').forEach((b) => b.setAttribute('aria-current', b.dataset.tela === tela ? 'page' : 'false'));
    ({ inicio: desenharInicio, calendario: desenharCalendario, reservas: desenharReservas, precos: desenharRegras })[tela]();
  }
  $$('[data-tela]').forEach((b) => b.addEventListener('click', () => { tela = b.dataset.tela; history.replaceState(null, '', `#${tela}`); desenhar(); scrollTo(0, 0); }));
  $('#restaurar').addEventListener('click', () => aplicar(() => B.restaurar(), 'Exemplo restaurado.'));

  /* ---------- login ---------- */
  const entrada = $('#entrada');
  const formLogin = $('#form-login');
  function pedirLogin(mensagem = '') {
    banco = { regras: banco.regras, reservas: [] };
    if (ficha.open) ficha.close();
    if (conta.aberta()) $('#conta').close();
    document.body.classList.add('fechado');
    $('.erro', formLogin).textContent = mensagem;
    if (!entrada.open) entrada.showModal();
  }
  async function abrirPainel() {
    try { banco = await B.carregarAdmin(); }
    catch (e) {
      if (e.message === 'sem_permissao') B.sair();
      return pedirLogin(e.message === 'sem_login' ? '' : explicar(e));
    }
    document.body.classList.remove('fechado');
    if (entrada.open) entrada.close();
    desenhar();
  }
  entrada.addEventListener('cancel', (ev) => ev.preventDefault());
  $('#ver-senha').addEventListener('click', (ev) => {
    const mostrar = formLogin.senha.type === 'password';
    formLogin.senha.type = mostrar ? 'text' : 'password';
    ev.currentTarget.textContent = mostrar ? 'Ocultar' : 'Mostrar';
    ev.currentTarget.setAttribute('aria-pressed', mostrar);
  });
  formLogin.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('.erro', formLogin).textContent = '';
    try { await B.entrar(formLogin.email.value.trim(), formLogin.senha.value); }
    catch (e) { $('.erro', formLogin).textContent = explicar(e); return; }
    formLogin.senha.value = '';
    await abrirPainel();
  });
  $('#sair').addEventListener('click', () => { B.sair(); location.reload(); });

  if (B.real) {
    $('.demo').hidden = true;
    $('#restaurar').hidden = true;
    /* pedido novo do site aparece ao voltar para o painel */
    const atualizar = () => { if (B.logado() && !ficha.open && !conta.aberta() && tela !== 'precos') abrirPainel(); };
    addEventListener('focus', atualizar);
    setInterval(atualizar, 5 * 60 * 1000);
    if (B.logado()) abrirPainel(); else { desenhar(); pedirLogin(); }
  } else {
    $('#sair').hidden = true;
    addEventListener('storage', () => { banco = B.ler(); if (tela !== 'precos') desenhar(); });
    desenhar();
  }
})();
