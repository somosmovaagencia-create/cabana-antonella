(function () {
  const S = window.SITIO;
  const R = window.Reservas;
  const G = window.Gestao;
  let banco = window.Banco.ler();
  /* preço vem das regras salvas no painel */
  S.cabana.precos = banco.regras;
  const fichas = () => {
    $('#ficha').replaceChildren();
    $('#ficha-sitio').replaceChildren();
    ficha($('#ficha'), 'cabana', 'Reservar a cabana', 'botao');
    ficha($('#ficha-sitio'), 'sitio', 'Consultar o sítio', 'botao botao-contorno');
  };
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  function el(tag, classe, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto) e.textContent = texto;
    return e;
  }

  /* Valor preenchido vira texto; vazio vira etiqueta no rascunho e nada no site publicado. */
  function campo(tag, valor, oQueFalta) {
    if (valor) return el(tag, '', valor);
    if (!S.rascunho) return null;
    const e = el(tag);
    e.append(el('span', 'preencher', `A preencher: ${oQueFalta}`));
    return e;
  }
  const juntar = (pai, ...filhos) => { pai.append(...filhos.filter(Boolean)); return pai; };

  /* Fotos: se o arquivo não existir, o quadro some (no rascunho, mostra o nome esperado). */
  function foto(quadro, arquivo, alt, aoCarregar) {
    const img = new Image();
    img.alt = alt || '';
    img.onload = () => { if (aoCarregar) aoCarregar(); };
    img.onerror = () => {
      img.remove();
      if (S.rascunho) quadro.append(el('span', 'nome-arquivo', `fotos/${arquivo}`));
      else quadro.remove();
    };
    img.src = `fotos/${arquivo}`;
    quadro.prepend(img);
  }
  $$('[data-foto]').forEach((q) => foto(q, q.dataset.foto, q.dataset.alt || 'Cabana Nascer do Sol ao pôr do sol'));

  const reais = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });

  /* Fichas da cabana e do sítio */
  const form = $('#form-reserva');
  const espacos = { cabana: S.cabana, sitio: S.sitio };

  function ficha(destino, chave, textoBotao, classeBotao) {
    const e = espacos[chave];
    const itens = el('ul', 'itens');
    e.itens.forEach((i) => { const li = campo('li', i, 'o que tem'); if (li) itens.append(li); });
    const dados = el('dl', 'dados');
    const precos = !e.precos ? [['Diária', e.diaria, 'valor da diária']]
      : S.mostrarPrecos ? [['Segunda a quinta', reais(e.precos.semana)], ['Sexta a domingo e feriados', reais(e.precos.fimDeSemana)]]
        : [['Diária', 'Veja nas suas datas']];
    [['Acomoda', e.capacidade, 'quantas pessoas'], ...precos].forEach(([rotulo, v, falta]) => {
      const dd = campo('dd', v, falta);
      if (dd) dados.append(juntar(el('div'), el('dt', '', rotulo), dd));
    });
    const botao = el('a', classeBotao, textoBotao);
    botao.href = '#reservar';
    botao.addEventListener('click', () => { form.espaco.value = chave; ajustarHospedes(); calendario.revisar(); $('.erro', form).textContent = ''; });
    const condicoes = el('ul', 'condicoes');
    (e.condicoes || []).forEach((c) => condicoes.append(el('li', '', c)));
    juntar(destino, dados, itens, e.condicoes ? condicoes : null, botao);
  }
  fichas();

  /* Galeria */
  const mosaico = $('#mosaico');
  const ampliada = $('#ampliada');
  const galeria = [$('#galeria'), $('.topo a[href="#galeria"]')];
  if (!S.rascunho) galeria.forEach((e) => { e.hidden = true; });
  for (let i = 1; i <= 8; i++) {
    const arquivo = `galeria-${i}.jpg`;
    const b = el('button', 'ladrilho');
    b.type = 'button';
    b.disabled = true;
    b.setAttribute('aria-label', `Ampliar foto ${i}`);
    b.addEventListener('click', () => {
      $('img', ampliada).src = `fotos/${arquivo}`;
      $('img', ampliada).alt = `Foto ${i} do Sítio Antonella`;
      ampliada.showModal();
    });
    mosaico.append(b);
    foto(b, arquivo, '', () => { b.disabled = false; galeria.forEach((e) => { e.hidden = false; }); });
  }

  /* Depoimentos */
  const falas = S.depoimentos.filter((d) => d.texto || S.rascunho);
  falas.forEach((d) => {
    $('#falas').append(juntar(el('figure'),
      campo('blockquote', d.texto, 'depoimento de um hóspede'),
      campo('figcaption', d.autor, 'nome do hóspede')));
  });
  if (!falas.length) $('#depoimentos').remove();

  /* Perguntas */
  const I = S.informacoes;
  const perguntas = [
    ['A que horas posso entrar e sair?', [I.checkin && `Entrada ${I.checkin}.`, I.checkout && `Saída ${I.checkout}.`].filter(Boolean).join(' '), 'horário de entrada e saída'],
    ['Tem um mínimo de noites?', I.minimoNoites, 'mínimo de noites'],
    ['Quais são as formas de pagamento?', I.pagamento, 'formas de pagamento'],
    ['E se eu precisar cancelar?', I.cancelamento, 'regra de cancelamento'],
    ['Posso levar crianças?', I.criancas, 'regra para crianças'],
    ['Aceitam animais de estimação?', I.animais, 'regra para animais'],
    ['A diária inclui alimentação?', I.cafe, 'alimentação'],
    ['Preciso levar roupa de cama e toalha?', I.enxoval, 'o que o hóspede precisa levar']
  ].filter(([, r]) => r || S.rascunho);
  perguntas.forEach(([p, r, falta]) => {
    $('#faq').append(juntar(el('details'), el('summary', '', p), campo('p', r, falta)));
  });
  if (!perguntas.length) $('#duvidas').remove();

  /* Contatos e localização */
  const zap = R.linkWhatsApp(S.whatsapp, 'Olá! Vim pelo site e quero saber sobre a Cabana Nascer do Sol.');
  $$('[data-zap], [data-whatsapp]').forEach((a) => { a.href = zap; });
  $$('[data-whatsapp]').forEach((a) => { a.textContent = `WhatsApp ${S.whatsappExibido}`; });
  $$('[data-instagram]').forEach((a) => { a.href = S.instagram; a.target = '_blank'; a.rel = 'noopener'; });
  $('#endereco').textContent = S.comoChegar;
  if (S.destino) {
    const ponto = encodeURIComponent(S.destino);
    $('#link-maps').href = `https://www.google.com/maps/dir/?api=1&destination=${ponto}`;
    $('#link-waze').href = `https://waze.com/ul?ll=${ponto}&navigate=yes`;
    $('#rotas-aviso').hidden = S.destinoExato;
  } else $('#rotas').remove();

  /* Pedido de reserva */
  Object.entries(espacos).forEach(([chave, e]) => form.espaco.add(new Option(e.nome, chave)));

  function ajustarHospedes() {
    const antes = Number(form.hospedes.value) || 2;
    const max = espacos[form.espaco.value].maxHospedes;
    form.hospedes.length = 0;
    for (let n = 1; n <= max; n++) form.hospedes.add(new Option(n === 1 ? '1 pessoa' : `${n} pessoas`, n));
    form.hospedes.value = Math.min(antes, max);
  }
  ajustarHospedes();
  form.espaco.addEventListener('change', ajustarHospedes);

  /* Aqui é só a busca; valor e dados do hóspede ficam em reserva.html */
  const erroNaTela = (texto) => { $('.erro', form).textContent = texto; };
  const calendario = window.Calendario($('.calendario', form), form, () => banco);
  form.addEventListener('change', () => erroNaTela(''));
  form.espaco.addEventListener('change', calendario.revisar);

  /* busca preços e datas fechadas ao abrir e sempre que a pessoa volta para a aba */
  async function atualizar() {
    try { banco = await window.Banco.carregar(); } catch { return false; }
    S.cabana.precos = banco.regras;
    fichas();
    calendario.revisar();
    return true;
  }
  addEventListener('storage', atualizar);
  addEventListener('focus', atualizar);

  let buscando = false;
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (buscando) return;
    const pedido = { espaco: form.espaco.value, chegada: form.chegada.value, saida: form.saida.value, hospedes: form.hospedes.value };
    if (R.validar(pedido)) return erroNaTela(R.validar(pedido));
    buscando = true;
    await atualizar();
    buscando = false;
    if (!form.chegada.value || !G.podeSair(banco.reservas, pedido.espaco, pedido.chegada, pedido.saida, banco.regras)) {
      return erroNaTela('Essas datas acabaram de ficar indisponíveis. Escolha outras.');
    }
    /* na URL vão só datas e quantidade de pessoas, nenhum dado pessoal */
    const destino = new URLSearchParams(pedido);
    const versao = new URLSearchParams(location.search).get('versao');
    if (versao) destino.set('versao', versao);
    location.href = `reserva.html?${destino}`;
  });
  atualizar();

  /* Topo sólido depois da capa */
  const topo = $('.topo');
  const aoRolar = () => topo.classList.toggle('solido', scrollY > 60);
  addEventListener('scroll', aoRolar, { passive: true });
  aoRolar();

  /* Carrossel da cabana */
  const trilho = $('.trilho');
  const pontos = $('.pontos');
  const indice = () => Math.round(trilho.scrollLeft / (trilho.clientWidth || 1));
  const marcar = () => {
    if (pontos.children.length !== trilho.children.length) pontos.replaceChildren(...[...trilho.children].map(() => el('i')));
    [...pontos.children].forEach((ponto, n) => ponto.classList.toggle('atual', n === indice()));
  };
  const andar = (passo) => {
    const total = trilho.children.length;
    trilho.scrollTo({ left: ((indice() + passo + total) % total) * trilho.clientWidth });
  };
  trilho.style.scrollBehavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  $('.anterior').addEventListener('click', () => andar(-1));
  $('.proxima').addEventListener('click', () => andar(1));
  trilho.addEventListener('scroll', marcar, { passive: true });
  marcar();

  /* Experiências em abas */
  const paineis = $$('.paineis article');
  const abas = paineis.map((painel, n) => {
    const aba = el('button', '', painel.dataset.aba);
    aba.type = 'button';
    aba.id = `aba-${n}`;
    aba.setAttribute('role', 'tab');
    painel.id = `painel-${n}`;
    painel.setAttribute('role', 'tabpanel');
    painel.setAttribute('aria-labelledby', aba.id);
    aba.setAttribute('aria-controls', painel.id);
    aba.addEventListener('click', () => escolher(n));
    aba.addEventListener('keydown', (ev) => {
      const passo = { ArrowRight: 1, ArrowLeft: -1 }[ev.key];
      if (!passo) return;
      const destino = (n + passo + paineis.length) % paineis.length;
      escolher(destino);
      abas[destino].focus();
    });
    $('.abas').append(aba);
    return aba;
  });
  function escolher(n) {
    paineis.forEach((painel, i) => { painel.hidden = i !== n; });
    abas.forEach((aba, i) => { aba.setAttribute('aria-selected', i === n); aba.tabIndex = i === n ? 0 : -1; });
  }
  escolher(0);

  /* Balão de atendimento */
  const balao = $('.balao');
  /* aparece uma vez e some sozinho, para não cobrir o texto */
  let espera = setTimeout(() => { balao.hidden = false; espera = setTimeout(() => { balao.hidden = true; }, 9000); }, 8000);
  $('.fechar', balao).addEventListener('click', () => { clearTimeout(espera); balao.hidden = true; });
})();
