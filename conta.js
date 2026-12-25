/* Conta da estadia: confirmação com pagamento, check-in, consumo, alteração de datas e check-out. */
window.Conta = function ({ el, reais, br, noitesTexto, hoje, lerBanco, gravar, avisar }) {
  const R = window.Reservas;
  const G = window.Gestao;
  const caixa = document.querySelector('#conta');
  const form = caixa.querySelector('form');
  const corpo = form.querySelector('.corpo');
  const rodape = form.querySelector('footer');
  const FORMAS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Transferência'];
  const TITULOS = { confirmar: 'Confirmar reserva', checkin: 'Check-in', conta: 'Conta do hóspede', checkout: 'Check-out', estadia: 'Alterar estadia' };
  let r;
  let modo;

  const numero = (nome) => Number(form.elements[nome]?.value) || 0;
  function campo(rotulo, nome, atributos = {}, classe = '') {
    const l = el('label', classe, rotulo);
    const i = el(atributos.opcoes ? 'select' : 'input');
    i.name = nome;
    if (atributos.opcoes) atributos.opcoes.forEach((o) => i.add(new Option(o, o)));
    else Object.assign(i, atributos);
    l.append(i);
    return l;
  }
  const grupo = (...filhos) => { const d = el('div', 'campos'); d.append(...filhos); return d; };
  const botao = (texto, classe, aoClicar) => {
    const b = el('button', `botao ${classe}`, texto);
    b.type = 'button';
    b.addEventListener('click', aoClicar);
    return b;
  };
  const erro = (texto) => { form.querySelector('.erro').textContent = texto; };

  function resumo() {
    const dl = el('dl', 'totais');
    const linha = (rotulo, v, classe = '') => dl.append(el('dt', classe, rotulo), el('dd', classe, reais(v)));
    linha('Diárias', r.valor);
    if (G.consumoDe(r)) linha('Consumo', G.consumoDe(r));
    linha('Total', G.totalDe(r), 'forte');
    ((r.conta && r.conta.pagamentos) || []).forEach((p) => linha(`Recebido em ${p.forma}, ${br(p.em.slice(0, 10))}`, p.valor, 'pago'));
    if (!r.conta?.pagamentos?.length && r.pago) linha('Já recebido', r.pago, 'pago');
    linha('Falta receber', G.pendenteDe(r), 'falta');
    return dl;
  }

  function consumo() {
    const s = el('section', 'consumo');
    s.append(el('h3', '', 'Produtos e consumo'));
    const lista = el('ul');
    ((r.conta && r.conta.consumos) || []).forEach((c, n) => {
      const li = el('li', '', `${c.qtd} × ${c.descricao} · ${reais(c.qtd * c.valor)}`);
      li.append(botao('Tirar', 'claro pequeno', () => salvar({ ...r, conta: { ...r.conta, consumos: r.conta.consumos.filter((_, i) => i !== n) } }, 'Item retirado.')));
      lista.append(li);
    });
    if (!lista.children.length) lista.append(el('li', 'vazio', 'Nada lançado.'));
    s.append(lista, grupo(
      campo('Produto ou serviço', 'item', { type: 'text', placeholder: 'Ex.: água, lenha' }, 'inteiro'),
      campo('Quantidade', 'qtd', { type: 'number', min: '1', step: '1', value: '1' }),
      campo('Preço de cada (R$)', 'preco', { type: 'number', min: '0', step: '0.01' })
    ), botao('Lançar na conta', 'claro', () => {
      const descricao = form.elements.item.value.trim();
      if (!descricao || !(numero('qtd') > 0) || !(numero('preco') > 0)) return erro('Informe o produto, a quantidade e o preço.');
      const conta = r.conta || {};
      salvar({ ...r, conta: { ...conta, consumos: [...(conta.consumos || []), { descricao, qtd: numero('qtd'), valor: numero('preco') }] } }, 'Lançado.');
    }));
    return s;
  }

  const recebimento = (sugerido, rotulo = 'Recebendo agora (R$)') => grupo(
    campo(rotulo, 'recebido', { type: 'number', min: '0', step: '0.01', value: sugerido || '' }),
    campo('Forma de pagamento', 'forma', { opcoes: FORMAS })
  );
  const recebido = (base) => G.receber(base, numero('recebido'), form.elements.forma.value, new Date().toISOString());
  const excesso = () => numero('recebido') > G.pendenteDe(r) + 0.009;

  async function salvar(nova, mensagem, depois) {
    erro('');
    if (!(await gravar(nova, mensagem, erro))) return;
    r = lerBanco().reservas.find((x) => x.id === nova.id) || nova;
    if (depois) depois(); else desenhar();
  }

  const desenhos = {
    confirmar() {
      corpo.append(grupo(campo('Valor das diárias (R$)', 'valor', { type: 'number', min: '0', step: '0.01', value: r.valor || '' }, 'inteiro')));
      if (r.espaco === 'cabana') {
        const t = R.estimar(r.chegada, r.saida, lerBanco().regras);
        corpo.append(botao(`Usar valor no Pix: ${reais(t.pix)}`, 'claro', () => { form.elements.valor.value = t.pix; }));
      }
      const escolha = el('fieldset', 'escolha');
      escolha.append(el('legend', '', 'Como está o pagamento?'));
      [['tudo', 'Pagou tudo'], ['sinal', 'Deu um sinal'], ['depois', 'Vai pagar no check-in']].forEach(([valor, texto]) => {
        const l = el('label', 'chave');
        const i = el('input');
        Object.assign(i, { type: 'radio', name: 'pagou', value: valor });
        l.append(i, texto);
        escolha.append(l);
      });
      const dados = recebimento('', 'Valor do sinal (R$)');
      dados.hidden = true;
      escolha.addEventListener('change', () => {
        const q = form.elements.pagou.value;
        dados.hidden = q === 'depois';
        dados.firstChild.hidden = q !== 'sinal';
      });
      corpo.append(escolha, dados);
      rodape.append(botao('Confirmar reserva', '', () => {
        const q = form.elements.pagou.value;
        if (!q) return erro('Diga se o cliente pagou, deu sinal ou vai pagar.');
        let nova = { ...r, status: 'confirmada', valor: numero('valor') };
        const falta = G.pendenteDe(nova);
        const agora = q === 'tudo' ? falta : q === 'sinal' ? numero('recebido') : 0;
        if (q === 'sinal' && !(agora > 0 && agora < falta)) return erro(`O sinal precisa ser maior que zero e menor que ${reais(falta)}.`);
        if (G.conflito(lerBanco().reservas, nova, lerBanco().regras)) return erro('Essas datas já estão ocupadas.');
        nova = G.receber(nova, agora, form.elements.forma.value, new Date().toISOString());
        salvar(nova, 'Reserva confirmada.', () => caixa.close());
      }));
    },

    checkin() {
      const faltam = G.faltamFicha(r);
      corpo.append(resumo());
      if (faltam.length) corpo.append(el('p', 'alerta', 'Faltam dados pessoais a preencher.'));
      if (G.pendenteDe(r)) corpo.append(el('p', 'cobrar', `Cobrar ${reais(G.pendenteDe(r))} do hóspede.`), recebimento(G.pendenteDe(r)));
      if (G.pendenteDe(r)) rodape.append(botao('Só receber o pagamento', 'claro', () => {
        if (!numero('recebido') || excesso()) return erro('Confira o valor recebido.');
        salvar(recebido(r), 'Pagamento registrado.');
      }));
      rodape.append(botao('Fazer check-in', '', () => {
        if (excesso()) return erro('O valor recebido é maior do que falta.');
        const base = G.pendenteDe(r) ? recebido(r) : r;
        salvar({ ...base, conta: { ...base.conta, checkin: new Date().toISOString() } }, 'Check-in feito.', () => caixa.close());
      }));
    },

    conta() {
      corpo.append(resumo());
      if (G.pendenteDe(r)) {
        corpo.append(recebimento(G.pendenteDe(r)), botao('Pagar valor pendente', '', () => {
          if (!numero('recebido') || excesso()) return erro('Confira o valor recebido.');
          salvar(recebido(r), 'Pagamento registrado.');
        }));
      }
      corpo.append(consumo());
      rodape.append(botao('Alterar estadia', 'claro', () => abrir(r, 'estadia')));
      if (G.etapaDe(r) === 'hospedado') rodape.append(botao('Ir para o check-out', '', () => abrir(r, 'checkout')));
    },

    estadia() {
      const chegou = G.etapaDe(r) === 'hospedado';
      corpo.append(grupo(
        campo('Chegada', 'chegada', { type: 'date', value: r.chegada, disabled: chegou }),
        campo('Saída', 'saida', { type: 'date', value: r.saida }),
        campo('Valor das diárias (R$)', 'valor', { type: 'number', min: '0', step: '0.01', value: r.valor }, 'inteiro')
      ));
      const dica = el('p', 'dica');
      corpo.append(dica);
      const datas = () => ({ chegada: form.elements.chegada.value, saida: form.elements.saida.value });
      const explicar = () => {
        const { chegada, saida } = datas();
        if (!chegada || !saida || saida <= chegada) { dica.textContent = 'Escolha uma saída depois da chegada.'; return; }
        const noites = R.noites(chegada, saida) - R.noites(r.chegada, r.saida);
        const diferenca = numero('valor') - (Number(r.valor) || 0);
        dica.textContent = `${noitesTexto({ chegada, saida })}${noites ? ` (${noites > 0 ? '+' : ''}${noites})` : ''} · antes ${reais(r.valor)}${diferenca ? `, diferença ${reais(diferenca)}` : ''}`;
      };
      corpo.querySelectorAll('input[type=date]').forEach((i) => i.addEventListener('change', () => {
        const { chegada, saida } = datas();
        if (chegada && saida > chegada) form.elements.valor.value = G.valorComNovasDatas(r, chegada, saida, lerBanco().regras);
        explicar();
      }));
      form.elements.valor.addEventListener('input', explicar);
      explicar();
      rodape.append(botao('Voltar', 'claro', () => abrir(r, 'conta')), botao('Salvar alteração', '', () => {
        const nova = { ...r, ...datas(), valor: numero('valor') };
        if (!nova.chegada || !nova.saida || nova.saida <= nova.chegada) return erro('Escolha uma saída depois da chegada.');
        const outra = G.conflito(lerBanco().reservas, nova, lerBanco().regras);
        if (outra) return erro(`Datas ocupadas por ${outra.nome}, de ${br(outra.chegada)} a ${br(outra.saida)}.`);
        salvar(nova, 'Estadia alterada.', () => abrir(r, 'conta'));
      }));
    },

    checkout() {
      corpo.append(consumo(), resumo());
      if (G.pendenteDe(r)) {
        const liberar = el('label', 'chave');
        const i = el('input');
        Object.assign(i, { type: 'checkbox', name: 'emAberto' });
        liberar.append(i, 'Encerrar mesmo ficando valor em aberto');
        corpo.append(recebimento(G.pendenteDe(r)), liberar);
      }
      rodape.append(botao('Alterar estadia', 'claro', () => abrir(r, 'estadia')), botao('Finalizar check-out', '', () => {
        if (excesso()) return erro('O valor recebido é maior do que falta.');
        const base = G.pendenteDe(r) ? recebido(r) : r;
        if (G.pendenteDe(base) && !form.elements.emAberto?.checked) return erro(`Ainda faltam ${reais(G.pendenteDe(base))}.`);
        salvar({ ...base, conta: { ...base.conta, checkout: new Date().toISOString() } }, 'Check-out feito.', () => caixa.close());
      }));
    }
  };

  function desenhar() {
    form.querySelector('h2').textContent = TITULOS[modo];
    form.querySelector('.quem-e').textContent = `${r.nome || 'Sem nome'} · ${br(r.chegada)} a ${br(r.saida)} · ${noitesTexto(r)}`;
    corpo.replaceChildren();
    rodape.replaceChildren();
    erro('');
    desenhos[modo]();
  }

  function abrir(reserva, novoModo) {
    r = reserva;
    modo = novoModo;
    desenhar();
    if (!caixa.open) caixa.showModal();
  }

  form.addEventListener('submit', (ev) => ev.preventDefault());
  form.addEventListener('input', () => erro(''));
  form.querySelector('.fechar').addEventListener('click', () => caixa.close());

  /* botões que fazem sentido para a situação da reserva */
  function acoes(reserva) {
    const etapa = G.etapaDe(reserva);
    const lista = [];
    const novo = (texto, classe, m) => lista.push(botao(texto, `pequeno ${classe}`, () => abrir(reserva, m)));
    if (etapa === 'a-chegar') {
      if (reserva.chegada <= hoje) novo('Fazer check-in', '', 'checkin');
      novo('Pagamento e consumo', 'claro', 'conta');
    }
    if (etapa === 'hospedado') { novo('Conta e alterações', 'claro', 'conta'); novo('Fazer check-out', '', 'checkout'); }
    if (etapa === 'encerrada' && G.pendenteDe(reserva)) novo('Receber o que falta', '', 'conta');
    return lista;
  }

  return { abrir, acoes, aberta: () => caixa.open };
};
