/*
  ÚNICO ARQUIVO QUE VOCÊ PRECISA PREENCHER.
  Escreva entre as aspas, salve e atualize a página.

  rascunho: true  -> o que está vazio aparece marcado como "a preencher".
  rascunho: false -> o que está vazio some do site. Use antes de publicar.
*/
window.SITIO = {
  rascunho: false,

  whatsapp: '5573999535477',          // confirmar: número do Eduardo, tirado do Instagram
  whatsappExibido: '(73) 99953-5477',
  /* banco de reservas: a chave publishable é pública; as permissões ficam no próprio banco */
  supabase: { url: 'https://zdemwuqpqbyzvaidketm.supabase.co', chave: 'sb_publishable_DfQJ241vXADza0cmU3eQlQ_NR3TqE4h' },
  /* como a reserva termina: 'whatsapp' ou 'online' (pagamento pelo site, ainda em demonstração) */
  finalizacao: 'whatsapp',
  /* false: o valor só aparece depois de "Ver disponibilidade" */
  mostrarPrecos: false,
  /* versão de apresentação: aceita ?versao= no site e ?demo no painel. Colocar false ao lançar. */
  previa: true,
  instagram: 'https://www.instagram.com/sitioantonella.cabanascerdosol/',
  destino: '-13.6112479,-39.5509389', // latitude,longitude usada no Maps e no Waze
  destinoExato: false,                // false = o ponto é o povoado; troque o destino pela entrada do sítio e mude para true
  comoChegar: 'Povoado Alto do Paulo Bispo, na divisa entre a ponte de Teolândia e Wenceslau Guimarães (BA). A entrada é por estrada de chão, sentido Cocão.',

  cabana: {
    nome: 'Cabana Nascer do Sol',
    maxHospedes: 2,
    capacidade: 'Casal, até 2 pessoas',
    // diárias para o casal (só números)
    precos: { semana: 380, fimDeSemana: 450, descontoAposPrimeira: 0.30, descontoPix: 0.05 },
    condicoes: [
      '30% de desconto a partir da segunda diária',
      '5% de desconto no Pix, que soma com o da segunda diária',
      'Cartão de crédito em até 3 vezes sem juros',
      'Alimentação não inclusa: a cozinha é equipada e você leva a comida'
    ],
    // confirmar: itens vistos nas fotos do Instagram
    itens: ['Jacuzzi no deck', 'Vista para o vale', 'Cozinha equipada', 'Ar-condicionado']
  },

  sitio: {
    nome: 'Sítio Antonella',
    maxHospedes: 20,
    capacidade: 'Até 20 pessoas',
    diaria: 'A consultar',
    itens: ['Piscina', 'Churrasqueira', 'Área verde']
  },

  informacoes: {
    checkin: '',                      // ex.: 'a partir das 14h'
    checkout: '',
    minimoNoites: '',
    pagamento: 'No Pix, com 5% de desconto que soma com o desconto a partir da segunda diária, ou no cartão de crédito em até 3 vezes sem juros.',
    cancelamento: '',
    criancas: '',
    animais: '',
    cafe: 'Não. A diária não inclui alimentação. A cozinha tem todos os utensílios e você leva a sua comida.',
    enxoval: ''                       // roupa de cama e banho
  },

  /* Depoimentos: só de hóspedes de verdade, com autorização. */
  depoimentos: [
    { texto: '', autor: '' },
    { texto: '', autor: '' },
    { texto: '', autor: '' }
  ]
};
