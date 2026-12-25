/* Onde as reservas moram. Com Supabase configurado em conteudo.js, usa o banco de verdade.
   Sem ele, fica a demonstração local (só neste navegador, só no computador de desenvolvimento). */
(function (alvo) {
  const S = alvo.SITIO;
  const R = alvo.Reservas;
  const CHAVE = 'antonella-painel-demo';
  const SESSAO = 'antonella-sessao';
  const LOCAL = typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname);
  /* painel de demonstração: reservas inventadas, sem tocar no banco */
  const DEMO = !!S.previa && typeof location !== 'undefined' && /admin(\.html)?$/.test(location.pathname) && new URLSearchParams(location.search).has('demo');
  const CFG = !DEMO && S.supabase && S.supabase.url ? S.supabase : null;

  const regrasPadrao = () => ({ ...S.cabana.precos, minimoNoites: 1, horasPendente: 24, sitioBloqueiaCabana: true,
    especiais: [{ nome: 'Réveillon', de: '2026-12-30', ate: '2027-01-01', minimo: 2 }] });

  /* reservas inventadas, com datas a partir de hoje */
  function exemplo() {
    const regras = regrasPadrao();
    const hoje = R.hojeISO();
    const faz = (n, espaco, status, inicio, noites, nome, pago, obs) => {
      const chegada = R.somarDias(hoje, inicio);
      const saida = R.somarDias(chegada, noites);
      const ficha = n === 1 ? { documento: '111.444.777-35', email: 'casal@exemplo.test' } : {};
      const valor = status === 'bloqueio' ? 0 : espaco === 'sitio' ? 900 * noites : R.estimar(chegada, saida, regras).cartao;
      return { ...ficha, id: `ex${n}`, espaco, status, chegada, saida, nome, telefone: status === 'bloqueio' ? '' : '(73) 90000-000' + n,
        valor, pago: Math.round(valor * pago * 100) / 100, obs: obs || '', criada: new Date(Date.now() - n * 3600e3).toISOString() };
    };
    return { regras, reservas: [
      faz(1, 'cabana', 'confirmada', -1, 2, 'Casal Exemplo A', 1),
      faz(2, 'cabana', 'pendente', 3, 2, 'Cliente Exemplo B', 0, 'Quer comemorar aniversário'),
      faz(3, 'cabana', 'confirmada', 6, 3, 'Cliente Exemplo C', 0.5),
      faz(4, 'sitio', 'confirmada', 11, 2, 'Família Exemplo D', 0.5, '18 pessoas'),
      faz(5, 'cabana', 'bloqueio', 16, 2, 'Manutenção da jacuzzi', 0),
      faz(6, 'cabana', 'confirmada', 20, 2, 'Casal Exemplo E', 0.5),
      faz(7, 'sitio', 'pendente', 25, 2, 'Grupo Exemplo F', 0)
    ] };
  }

  /* ---------- conversão entre o banco e o site ---------- */
  const REGRAS = { semana: 'semana', fimDeSemana: 'fim_de_semana', descontoAposPrimeira: 'desconto_apos_primeira', descontoPix: 'desconto_pix',
    minimoNoites: 'minimo_noites', horasPendente: 'horas_pendente', sitioBloqueiaCabana: 'sitio_bloqueia_cabana', especiais: 'especiais' };
  const regrasDoBanco = (l) => Object.fromEntries(Object.entries(REGRAS).map(([site, col]) => [site, col === 'especiais' || col === 'sitio_bloqueia_cabana' ? l[col] : Number(l[col])]));
  const regrasParaBanco = (r) => Object.fromEntries(Object.entries(REGRAS).map(([site, col]) => [col, r[site]]));
  const COLUNAS = ['espaco', 'status', 'chegada', 'saida', 'nome', 'telefone', 'documento', 'estrangeiro', 'valor', 'pago', 'obs', 'nota', 'conta'];
  const FICHA = ['nascimento', 'nacionalidade', 'sexo', 'email', 'cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'motivo', 'transporte', 'origem', 'destino', 'placa', 'menores'];
  const doBanco = ({ ficha, ...l }) => ({ ...ficha, ...l, valor: Number(l.valor), pago: Number(l.pago) });
  function paraBanco(r) {
    const linha = Object.fromEntries(COLUNAS.filter((c) => r[c] !== undefined && r[c] !== '' ).map((c) => [c, r[c]]));
    ['nome', 'telefone', 'documento', 'obs'].forEach((c) => { linha[c] = r[c] || ''; });
    linha.valor = Number(r.valor) || 0;
    linha.pago = Number(r.pago) || 0;
    linha.ficha = Object.fromEntries(FICHA.filter((c) => r[c]).map((c) => [c, r[c]]));
    return linha;
  }

  /* ---------- Supabase por HTTP, sem biblioteca ---------- */
  const lerSessao = () => { try { return JSON.parse(localStorage.getItem(SESSAO)); } catch { return null; } };
  const guardarSessao = (s) => { if (s) localStorage.setItem(SESSAO, JSON.stringify(s)); else localStorage.removeItem(SESSAO); };

  async function pedirHttp(caminho, { metodo = 'GET', corpo, token, devolver } = {}) {
    const cabecalhos = { apikey: CFG.chave, 'Content-Type': 'application/json' };
    if (token) cabecalhos.Authorization = `Bearer ${token}`;
    if (devolver) cabecalhos.Prefer = 'return=representation';
    let resposta;
    try {
      resposta = await fetch(CFG.url + caminho, { method: metodo, headers: cabecalhos, body: corpo && JSON.stringify(corpo) });
    } catch { throw new Error('sem_conexao'); }
    const texto = await resposta.text();
    let dados = null;
    try { dados = texto ? JSON.parse(texto) : null; } catch { /* resposta sem JSON */ }
    if (!resposta.ok) {
      const erro = new Error((dados && (dados.message || dados.error_description || dados.msg)) || `erro_${resposta.status}`);
      erro.status = resposta.status;
      throw erro;
    }
    return dados;
  }

  function abrirSessao(d) {
    guardarSessao({ acesso: d.access_token, renovar: d.refresh_token, vence: Date.now() + (d.expires_in - 60) * 1000, email: d.user && d.user.email });
  }
  async function token() {
    const s = lerSessao();
    if (!s) throw new Error('sem_login');
    if (Date.now() < s.vence) return s.acesso;
    try {
      abrirSessao(await pedirHttp('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', corpo: { refresh_token: s.renovar } }));
    } catch (e) {
      if (e.message === 'sem_conexao') throw e;
      guardarSessao(null);
      throw new Error('sem_login');
    }
    return lerSessao().acesso;
  }
  const comoAdmin = async (caminho, opcoes = {}) => pedirHttp(caminho, { ...opcoes, token: await token() });

  /* ---------- demonstração local ---------- */
  function lerDemo() {
    if (!LOCAL && !DEMO) return { regras: { ...regrasPadrao(), especiais: [] }, reservas: [] };
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE));
      if (salvo && salvo.reservas) return salvo;
    } catch { /* dado ilegível: recomeça do exemplo */ }
    const novo = exemplo();
    gravarDemo(novo);
    return novo;
  }
  function gravarDemo(banco) {
    if (!LOCAL && !DEMO) throw new Error('sem_banco');
    localStorage.setItem(CHAVE, JSON.stringify(banco));
  }

  /* ---------- o que o site e o painel usam ---------- */
  let cache = { regras: { ...regrasPadrao(), especiais: [] }, reservas: [] };
  const ler = () => (CFG ? cache : lerDemo());

  async function carregar() {
    if (!CFG) return lerDemo();
    const [regras, datas] = await Promise.all([
      pedirHttp('/rest/v1/rpc/regras_publicas', { metodo: 'POST', corpo: {} }),
      pedirHttp('/rest/v1/rpc/datas_ocupadas', { metodo: 'POST', corpo: {} })
    ]);
    /* o banco já filtrou o que ocupa, então para o calendário tudo aqui é data fechada */
    cache = { regras: regrasDoBanco(regras), reservas: datas.map((d, i) => ({ ...d, id: `o${i}`, status: 'confirmada' })) };
    return cache;
  }

  async function pedir(p) {
    if (CFG) {
      await pedirHttp('/rest/v1/rpc/pedir_reserva', { metodo: 'POST', corpo: { p_espaco: p.espaco, p_chegada: p.chegada, p_saida: p.saida,
        p_hospedes: Number(p.hospedes), p_nome: p.nome, p_telefone: p.telefone, p_documento: p.documento, p_ficha: p.ficha || {} } });
      return;
    }
    const banco = lerDemo();
    const valor = p.espaco === 'cabana' ? R.estimar(p.chegada, p.saida, banco.regras).cartao : 0;
    banco.reservas.push({ ...p.ficha, id: `s${Date.now()}`, espaco: p.espaco, status: 'pendente', chegada: p.chegada, saida: p.saida, nome: p.nome, telefone: p.telefone,
      documento: p.documento, valor, pago: 0, obs: `Pedido pelo site, ${p.hospedes} hóspede(s)`, criada: new Date().toISOString() });
    gravarDemo(banco);
  }

  async function entrar(email, senha) {
    abrirSessao(await pedirHttp('/auth/v1/token?grant_type=password', { metodo: 'POST', corpo: { email, password: senha } }));
  }
  async function carregarAdmin() {
    if (!CFG) return lerDemo();
    if (!(await comoAdmin('/rest/v1/rpc/eh_admin', { metodo: 'POST', corpo: {} }))) throw new Error('sem_permissao');
    const [regras, reservas] = await Promise.all([
      comoAdmin('/rest/v1/regras?select=*'),
      comoAdmin('/rest/v1/reservas?select=*&order=chegada&limit=1000')
    ]);
    cache = { regras: regrasDoBanco(regras[0]), reservas: reservas.map(doBanco) };
    return cache;
  }
  async function salvar(r) {
    if (CFG) {
      const linhas = await comoAdmin(r.id ? `/rest/v1/reservas?id=eq.${encodeURIComponent(r.id)}` : '/rest/v1/reservas',
        { metodo: r.id ? 'PATCH' : 'POST', corpo: paraBanco(r), devolver: true });
      if (!linhas.length) throw new Error('sem_permissao');
      return doBanco(linhas[0]);
    }
    const banco = lerDemo();
    const salva = r.id ? r : { ...r, id: `r${Date.now()}`, criada: new Date().toISOString() };
    banco.reservas = r.id ? banco.reservas.map((x) => (x.id === r.id ? r : x)) : [...banco.reservas, salva];
    gravarDemo(banco);
    return salva;
  }
  async function excluir(id) {
    if (CFG) return void (await comoAdmin(`/rest/v1/reservas?id=eq.${encodeURIComponent(id)}`, { metodo: 'DELETE' }));
    const banco = lerDemo();
    banco.reservas = banco.reservas.filter((x) => x.id !== id);
    gravarDemo(banco);
  }
  async function salvarRegras(regras) {
    if (CFG) {
      const linhas = await comoAdmin('/rest/v1/regras?id=eq.true', { metodo: 'PATCH', corpo: regrasParaBanco(regras), devolver: true });
      if (!linhas.length) throw new Error('sem_permissao');
      return;
    }
    gravarDemo({ ...lerDemo(), regras });
  }

  const api = { real: !!CFG, ativo: !!CFG || LOCAL || DEMO, ler, carregar, pedir, entrar, carregarAdmin, salvar, excluir, salvarRegras,
    logado: () => !!lerSessao(), sair: () => guardarSessao(null), restaurar: () => gravarDemo(exemplo()) };
  if (typeof module !== 'undefined') module.exports = api; else alvo.Banco = api;
})(typeof window !== 'undefined' ? window : globalThis);
