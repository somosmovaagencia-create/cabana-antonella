/* Página da reserva: mostra o valor das datas escolhidas e conclui conforme a versão.
   'online'   → Reservar → dados do hóspede → pagamento (ainda demonstração)
   'whatsapp' → valor e botão para finalizar no WhatsApp */
(async function () {
  const S = window.SITIO;
  const R = window.Reservas;
  const G = window.Gestao;
  const B = window.Banco;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const el = (tag, texto, classe) => { const e = document.createElement(tag); if (texto) e.textContent = texto; if (classe) e.className = classe; return e; };
  const reais = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });
  const br = (s) => s.split('-').reverse().join('/');

  const url = new URLSearchParams(location.search);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const versao = ((local || S.previa) && url.get('versao')) || S.finalizacao;
  const chave = url.get('espaco') === 'sitio' ? 'sitio' : 'cabana';
  const espaco = S[chave];
  const chegada = url.get('chegada') || '';
  const saida = url.get('saida') || '';
  const hospedes = Math.min(Math.max(parseInt(url.get('hospedes'), 10) || 1, 1), espaco.maxHospedes);
  const data = /^\d{4}-\d{2}-\d{2}$/;

  let banco;
  async function livre() {
    banco = await B.carregar();
    return data.test(chegada) && data.test(saida) && !R.validar({ espaco: chave, chegada, saida, hospedes })
      && G.podeSair(banco.reservas, chave, chegada, saida, banco.regras);
  }
  let disponivel = false;
  try { disponivel = await livre(); } catch {
    $('.carregando').textContent = 'Não conseguimos conferir as datas agora. Tente de novo em instantes.';
    return;
  }
  $('.carregando').hidden = true;
  if (!disponivel) { $('.indisponivel').hidden = false; return; }
  $('.colunas').hidden = false;

  const noites = R.noites(chegada, saida);
  const temPreco = chave === 'cabana';
  const valor = temPreco ? R.estimar(chegada, saida, banco.regras) : null;
  const online = versao === 'online' && temPreco;
  const textoNoites = `${noites} ${noites === 1 ? 'noite' : 'noites'}`;

  /* resumo ao lado */
  $('#r-espaco').textContent = espaco.nome;
  $('#r-chegada').textContent = br(chegada);
  $('#r-saida').textContent = br(saida);
  $('#r-pessoas').textContent = `${hospedes} ${hospedes === 1 ? 'pessoa' : 'pessoas'} · ${textoNoites}`;
  const linha = (rotulo, v, classe) => $('#r-conta').append(el('dt', rotulo, classe), el('dd', v, classe));
  if (temPreco) {
    const cheio = R.estimar(chegada, saida, { ...banco.regras, descontoAposPrimeira: 0 }).cartao;
    linha(`Diárias (${textoNoites})`, reais(cheio));
    if (cheio > valor.cartao) linha('Desconto a partir da 2ª noite', `- ${reais(Math.round((cheio - valor.cartao) * 100) / 100)}`, 'desconto');
    linha('Total no cartão', reais(valor.cartao), 'forte');
    linha('Total no Pix', reais(valor.pix), 'forte desconto');
  } else {
    linha('Total', 'A consultar', 'forte');
  }

  /* tela da seleção */
  $('#s-titulo').textContent = espaco.nome;
  $('#s-total').textContent = temPreco ? `${reais(valor.pix)} no Pix` : 'Valor a consultar';
  if (temPreco) $('#s-parcelado').textContent = `ou ${reais(valor.cartao)} no cartão, em até 3 vezes sem juros`;
  (espaco.itens || []).filter(Boolean).forEach((i) => $('#s-itens').append(el('li', i)));
  (espaco.condicoes || []).forEach((c) => $('#s-condicoes').append(el('li', c)));

  const mensagem = (contato) => R.mensagem({ espaco: espaco.nome, chegada, saida, hospedes, ...contato, valor: temPreco ? `${reais(valor.pix)} no Pix ou ${reais(valor.cartao)} no cartão` : '' });
  const zap = (contato) => R.linkWhatsApp(S.whatsapp, mensagem(contato));

  if (online) {
    $('.passos').hidden = false;
    $('#reservar-agora').hidden = false;
  } else {
    $('#pelo-zap').hidden = false;
  }

  function tela(nome) {
    $$('[data-tela]').forEach((t) => { t.hidden = t.dataset.tela !== nome; });
    $$('[data-passo]').forEach((p) => p.toggleAttribute('aria-current', p.dataset.passo === nome));
    scrollTo(0, 0);
  }
  tela('selecao');
  $('#reservar-agora').addEventListener('click', () => tela('dados'));
  $('#pelo-zap').addEventListener('click', () => tela('contato'));

  const hospede = $('#form-hospede');
  const pagamento = $('#form-pagamento');
  const ERROS = {
    nome_invalido: 'Escreva o seu nome e sobrenome.',
    email_invalido: 'Confira o seu e-mail.',
    telefone_invalido: 'Escreva o seu celular com DDD.',
    nascimento_invalido: 'Informe a sua data de nascimento.',
    menor_de_idade: 'A reserva precisa ser feita por uma pessoa maior de 18 anos.',
    cpf_invalido: 'Confira o seu CPF.',
    datas_ocupadas: 'Essas datas acabaram de ficar indisponíveis. Toque em "Trocar datas".',
    minimo_de_noites: 'Esse período não atinge o mínimo de noites.',
    muitos_pedidos: 'Você já tem pedidos aguardando resposta. Fale com a gente pelo WhatsApp.'
  };
  const campo = (n) => hospede.elements[n].value.trim();
  function conferir() {
    if (!campo('nome') || !campo('sobrenome')) return 'nome_invalido';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(campo('email'))) return 'email_invalido';
    if (campo('telefone').replace(/\D/g, '').length < 10) return 'telefone_invalido';
    if (!campo('nascimento') || campo('nascimento') < '1900-01-01') return 'nascimento_invalido';
    if (G.menor(campo('nascimento'), R.hojeISO())) return 'menor_de_idade';
    if (!G.cpfValido(campo('documento'))) return 'cpf_invalido';
    return '';
  }

  hospede.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const falta = conferir();
    $('.erro', hospede).textContent = ERROS[falta] || '';
    if (falta) return;
    const [pix, cartao] = $$('.opcao span', pagamento);
    pix.textContent = `Pix: ${reais(valor.pix)} (5% de desconto)`;
    cartao.textContent = `Cartão: ${reais(valor.cartao)}, em até 3 vezes sem juros`;
    tela('pagamento');
  });

  function terminar(titulo, texto, contato) {
    $('#fim-titulo').textContent = titulo;
    $('#fim-texto').textContent = texto;
    $('#fim-zap').href = zap(contato);
    $('.voltar', $('header')).hidden = true;
    tela('fim');
  }

  let enviando = false;

  /* versão WhatsApp: cria a pré-reserva no painel e abre a conversa com os dados */
  const contato = $('#form-contato');
  contato.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (enviando) return;
    const dados = Object.fromEntries(['nome', 'telefone', 'documento'].map((n) => [n, contato.elements[n].value.trim()]));
    const falta = dados.nome.length < 2 ? 'nome_invalido' : dados.telefone.replace(/\D/g, '').length < 10 ? 'telefone_invalido'
      : !G.cpfValido(dados.documento) ? 'cpf_invalido' : '';
    $('.erro', contato).textContent = falta === 'nome_invalido' ? 'Escreva o seu nome completo.' : ERROS[falta] || '';
    if (falta) return;
    enviando = true;
    /* a aba precisa abrir no toque; o endereço entra depois que o pedido for aceito */
    const aba = window.open('', '_blank');
    if (aba) aba.opener = null;
    let registrado = false;
    if (B.ativo) {
      try {
        await B.pedir({ espaco: chave, chegada, saida, hospedes, ...dados });
        registrado = true;
      } catch (e) {
        /* banco fora do ar não pode impedir o cliente de falar com a gente */
        if (ERROS[e.message]) { aba?.close(); $('.erro', contato).textContent = ERROS[e.message]; enviando = false; return; }
      }
    }
    if (aba) aba.location = zap(dados);
    terminar(registrado ? 'Pré-reserva feita' : 'Falta enviar no WhatsApp',
      registrado ? 'Envie a mensagem no WhatsApp para a gente confirmar. Se o WhatsApp não abriu, toque no botão abaixo.'
        : 'Não conseguimos registrar o pedido. Toque no botão abaixo para garantir o atendimento.', dados);
  });

  pagamento.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (enviando) return;
    enviando = true;
    $('.erro', pagamento).textContent = '';
    const nome = `${campo('nome')} ${campo('sobrenome')}`;
    let registrado = false;
    if (B.ativo) {
      try {
        await B.pedir({ espaco: chave, chegada, saida, hospedes, nome, telefone: campo('telefone'), documento: campo('documento'),
          ficha: { email: campo('email'), nascimento: campo('nascimento'), nacionalidade: campo('nacionalidade'), forma: pagamento.elements.forma.value } });
        registrado = true;
      } catch (e) {
        if (ERROS[e.message]) { $('.erro', pagamento).textContent = ERROS[e.message]; enviando = false; return; }
      }
    }
    terminar('Pedido enviado', registrado ? 'Recebemos o seu pedido. Nada foi cobrado; a data fica reservada depois da nossa confirmação.'
      : 'Não conseguimos registrar o pedido. Envie pelo WhatsApp para garantir o atendimento.', { nome });
  });
})();
