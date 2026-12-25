/* Calendário do site: risca o que está ocupado e só deixa escolher períodos que cabem nas regras. */
window.Calendario = function (caixa, form, lerBanco) {
  const R = window.Reservas;
  const G = window.Gestao;
  const hoje = R.hojeISO();
  const limite = R.limiteISO(hoje);
  const botoes = [...form.querySelectorAll('.data')];
  let mes = hoje.slice(0, 7);
  let escolhendo = 'chegada';

  const el = (tag, classe, texto) => {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  };
  const br = (s) => s.split('-').reverse().join('/');
  const andar = (m, n) => { const [a, b] = m.split('-').map(Number); return R.hojeISO(new Date(a, b - 1 + n, 1)).slice(0, 7); };

  function mostrarDatas() {
    botoes.forEach((b) => {
      const v = form[b.dataset.ponta].value;
      b.textContent = v ? br(v) : 'Escolher';
      b.setAttribute('aria-expanded', !caixa.hidden && escolhendo === b.dataset.ponta);
    });
  }
  function definir(chegada, saida) {
    form.chegada.value = chegada;
    form.saida.value = saida;
    mostrarDatas();
    form.chegada.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function escolher(iso) {
    if (escolhendo === 'chegada') {
      escolhendo = 'saida';
      definir(iso, '');
      desenhar();
    } else {
      definir(form.chegada.value, iso);
      fechar();
      botoes[1].focus();
    }
  }

  function desenharMes(m) {
    const { reservas, regras } = lerBanco();
    const espaco = form.espaco.value;
    const chegada = form.chegada.value;
    const saida = form.saida.value;
    const [ano, num] = m.split('-').map(Number);
    const bloco = el('div');
    bloco.append(el('h4', '', new Date(ano, num - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })));
    const grade = el('div', 'cal-grade');
    ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].forEach((d) => grade.append(el('small', '', d)));
    for (let i = 0; i < new Date(ano, num - 1, 1).getDay(); i++) grade.append(el('span'));
    for (let d = 1; d <= new Date(ano, num, 0).getDate(); d++) {
      const iso = `${m}-${String(d).padStart(2, '0')}`;
      const ocupado = !!G.conflito(reservas, { espaco, chegada: iso, saida: R.somarDias(iso, 1) }, regras);
      const podeIr = iso <= limite && (escolhendo === 'saida' && chegada && iso > chegada
        ? G.podeSair(reservas, espaco, chegada, iso, regras)
        : G.podeChegar(reservas, espaco, iso, hoje, regras));
      const ponta = iso === chegada || iso === saida;
      const b = el('button', [ocupado && !podeIr && iso >= hoje ? 'ocupado' : '', ponta ? 'ponta' : '', chegada && saida && iso > chegada && iso < saida ? 'meio' : ''].join(' ').trim(), String(d));
      b.type = 'button';
      b.disabled = !podeIr;
      b.dataset.dia = iso;
      b.setAttribute('aria-label', `${br(iso)}${ocupado ? ', indisponível' : ''}${ponta ? ', escolhido' : ''}`);
      b.addEventListener('click', () => escolher(iso));
      grade.append(b);
    }
    bloco.append(grade);
    return bloco;
  }

  function desenhar() {
    const { regras } = lerBanco();
    const chegada = form.chegada.value;
    const minimo = G.minimoDe(escolhendo === 'saida' && chegada ? chegada : hoje, regras);
    const barra = el('div', 'cal-barra');
    const antes = el('button', '', '‹');
    const depois = el('button', '', '›');
    antes.type = depois.type = 'button';
    antes.setAttribute('aria-label', 'Mês anterior');
    depois.setAttribute('aria-label', 'Próximo mês');
    antes.disabled = mes <= hoje.slice(0, 7);
    depois.disabled = mes >= limite.slice(0, 7);
    antes.addEventListener('click', () => { mes = andar(mes, -1); desenhar(); });
    depois.addEventListener('click', () => { mes = andar(mes, 1); desenhar(); });
    const dica = escolhendo === 'saida' && chegada ? `Agora a saída. Chegada em ${br(chegada)}${minimo > 1 ? `, mínimo de ${minimo} noites` : ''}.` : 'Escolha o dia da chegada.';
    barra.append(antes, el('p', '', dica), depois);
    const meses = el('div', 'cal-meses');
    meses.append(desenharMes(mes), desenharMes(andar(mes, 1)));
    caixa.replaceChildren(barra, meses, el('p', 'cal-legenda', 'Dias riscados estão ocupados. Os apagados já passaram ou não comportam o mínimo de noites.'));
    mostrarDatas();
  }

  function fechar() { caixa.hidden = true; mostrarDatas(); }

  botoes.forEach((b) => b.addEventListener('click', () => {
    const ponta = b.dataset.ponta === 'saida' && form.chegada.value ? 'saida' : 'chegada';
    if (!caixa.hidden && escolhendo === ponta) return fechar();
    escolhendo = ponta;
    mes = (form.chegada.value || hoje).slice(0, 7);
    caixa.hidden = false;
    desenhar();
  }));
  caixa.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { fechar(); botoes[0].focus(); } });

  return {
    /* trocou de espaço ou chegou reserva nova: apaga a escolha que deixou de valer */
    revisar() {
      const { reservas, regras } = lerBanco();
      const { value: chegada } = form.chegada;
      const { value: saida } = form.saida;
      const espaco = form.espaco.value;
      const vale = !chegada || (saida ? G.podeSair(reservas, espaco, chegada, saida, regras) : G.podeChegar(reservas, espaco, chegada, hoje, regras));
      if (!vale) { escolhendo = 'chegada'; definir('', ''); }
      if (!caixa.hidden) desenhar(); else mostrarDatas();
    },
    limpar() { form.chegada.value = form.saida.value = ''; escolhendo = 'chegada'; fechar(); }
  };
};
