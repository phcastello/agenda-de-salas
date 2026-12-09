const paginaReservas = document.querySelector('#reservas');
const paginaSalas = document.querySelector('#salas');
const linksMenu = document.querySelectorAll('[data-view]');
const filtros = document.querySelector('#filtros');
const busca = document.querySelector('#busca');
const limparBusca = document.querySelector('#limpar-busca');
const filtroSala = document.querySelector('#filtro-sala');
const filtroData = document.querySelector('#filtro-data');
const limparFiltros = document.querySelector('#limpar-filtros');
const contagem = document.querySelector('#contagem');
const listaReservas = document.querySelector('#lista-reservas');
const listaSalas = document.querySelector('#lista-salas');
const contagemSalas = document.querySelector('#contagem-salas');
const modeloReserva = document.querySelector('#modelo-reserva');
const modeloSala = document.querySelector('#modelo-sala');

const formatoData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' });
const formatoPeriodo = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });
const comparador = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

let reservas = [];
let salas = [];
let salasPorId = new Map();
let horariosPorInicio = new Map();
let reservaAberta;
let telaAtual = 'reservas';

function dataDaAgenda(data) {
  return new Date(`${data}T12:00:00Z`);
}

function normalizar(texto) {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
}

function preencher(modelo, campos) {
  for (const [campo, valor] of Object.entries(campos)) {
    modelo.querySelector(`[data-campo="${campo}"]`).textContent = valor;
  }
}

function criarAviso(titulo, mensagem, acao) {
  const aviso = document.createElement('section');
  aviso.className = 'empty-state';
  const heading = document.createElement('h2');
  heading.textContent = titulo;
  const texto = document.createElement('p');
  texto.textContent = mensagem;
  aviso.append(heading, texto);
  if (acao) {
    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'text-button';
    botao.textContent = acao.rotulo;
    botao.addEventListener('click', acao.executar);
    aviso.append(botao);
  }
  return aviso;
}

function mostrarTela(focar = false) {
  const hash = location.hash;
  if (hash === '#conteudo') return;
  const tela = hash === '#salas' ? 'salas' : 'reservas';
  if (tela !== telaAtual) selecionarReserva();
  telaAtual = tela;
  paginaReservas.hidden = tela !== 'reservas';
  paginaSalas.hidden = tela !== 'salas';
  for (const link of linksMenu) {
    if (link.dataset.view === tela) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (focar) document.querySelector(`#titulo-${tela}`).focus();
}

function renderizarFiltros() {
  const datas = [...new Set(reservas.map((reserva) => reserva.data))];
  const periodo = document.querySelector('#periodo');
  periodo.hidden = datas.length === 0;
  if (datas.length) {
    const inicio = dataDaAgenda(datas[0]);
    const fim = dataDaAgenda(datas.at(-1));
    document.querySelector('#periodo-texto').textContent = formatoPeriodo.formatRange(inicio, fim);
  }

  const salaSelecionada = filtroSala.value;
  filtroSala.replaceChildren(
    new Option('Todas as salas', ''),
    ...salas.map((sala) => new Option(sala.nome, sala.id)),
  );
  if (salas.some((sala) => String(sala.id) === salaSelecionada)) filtroSala.value = salaSelecionada;

  filtros.hidden = false;
}

function criarLinhaReserva(reserva) {
  const fragmento = modeloReserva.content.cloneNode(true);
  const sala = salasPorId.get(reserva.salaId);
  const fim = horariosPorInicio.get(reserva.horario);
  preencher(fragmento, {
    id: reserva.id,
    atividade: reserva.atividade,
    responsavel: reserva.responsavel,
    sala: sala?.nome ?? reserva.salaId,
    inicio: reserva.horario,
    fim: fim ? `até ${fim}` : '',
  });
  const botao = fragmento.querySelector('[data-campo="acao"]');
  botao.setAttribute('aria-label', `Detalhes da reserva ${reserva.id}`);
  botao.dataset.reserva = reserva.id;
  const detalhes = fragmento.querySelector('[data-campo="detalhes"]');
  detalhes.id = `detalhes-${reserva.id}`;
  detalhes.setAttribute('aria-label', `Dados da reserva ${reserva.id}`);
  botao.setAttribute('aria-controls', detalhes.id);

  const campos = [['Data', formatoData.format(dataDaAgenda(reserva.data))]];
  if (sala?.localizacao) campos.push(['Localização', sala.localizacao]);
  if (reserva.observacoes) campos.push(['Observações', reserva.observacoes]);
  for (const [rotulo, valor] of campos) {
    const grupo = document.createElement('div');
    if (rotulo === 'Observações') grupo.className = 'detail-notes';
    const termo = document.createElement('dt');
    termo.textContent = rotulo;
    const descricao = document.createElement('dd');
    descricao.textContent = valor;
    grupo.append(termo, descricao);
    detalhes.append(grupo);
  }

  if (reservaAberta === reserva.id) exibirDetalhes(botao, true);
  botao.addEventListener('click', () => selecionarReserva(botao));
  return fragmento;
}

function criarGrupoData(data, reservasDoDia) {
  const card = document.createElement('section');
  card.className = 'day-card';
  const titulo = document.createElement('h2');
  titulo.className = 'day-heading';
  const icone = document.createElement('span');
  icone.className = 'icon icon-calendar';
  icone.setAttribute('aria-hidden', 'true');
  const textoData = formatoData.format(dataDaAgenda(data));
  titulo.append(icone, `${textoData[0].toLocaleUpperCase('pt-BR')}${textoData.slice(1)}`);

  const cabecalho = document.createElement('div');
  cabecalho.className = 'list-head';
  cabecalho.setAttribute('aria-hidden', 'true');
  for (const texto of ['Horário', 'Reserva', 'Sala', 'Responsável', '']) {
    const coluna = document.createElement('span');
    coluna.textContent = texto;
    cabecalho.append(coluna);
  }

  const lista = document.createElement('ul');
  lista.className = 'booking-list';
  lista.setAttribute('role', 'list');
  for (const reserva of reservasDoDia) lista.append(criarLinhaReserva(reserva));
  card.append(titulo, cabecalho, lista);
  return card;
}

function renderizarReservas() {
  const pesquisa = normalizar(busca.value.trim());
  const termos = pesquisa ? pesquisa.split(/\s+/) : [];
  const dataSelecionada = filtroData.value;
  const resultados = reservas.filter((reserva) => {
    if (dataSelecionada && reserva.data !== dataSelecionada) return false;
    if (filtroSala.value && String(reserva.salaId) !== filtroSala.value) return false;
    if (!termos.length) return true;

    const sala = salasPorId.get(reserva.salaId);
    const codigoCompacto = String(reserva.id).replace(/[^\p{L}\p{N}]/gu, '');
    const texto = normalizar([
      reserva.id, codigoCompacto, reserva.responsavel, reserva.atividade, sala?.nome, reserva.salaId,
    ].join(' '));
    return termos.every((termo) => texto.includes(termo));
  });

  const comFiltro = Boolean(pesquisa || filtroSala.value || dataSelecionada);
  limparBusca.hidden = !busca.value;
  limparFiltros.hidden = !comFiltro;
  const total = resultados.length;
  const unidade = total === 1 ? 'reserva' : 'reservas';
  const totalVisivel = document.createElement('strong');
  totalVisivel.textContent = `${total} ${unidade}`;
  contagem.replaceChildren(totalVisivel);
  if (comFiltro) contagem.append(` de ${reservas.length}`);

  if (reservaAberta && !resultados.some((reserva) => reserva.id === reservaAberta)) reservaAberta = undefined;
  if (!resultados.length) {
    listaReservas.replaceChildren(comFiltro
      ? criarAviso('Nenhuma reserva encontrada', 'Tente outro termo ou limpe os filtros.')
      : criarAviso('Nenhuma reserva', 'A agenda está vazia.'));
    return;
  }

  const porData = new Map();
  for (const reserva of resultados) {
    if (!porData.has(reserva.data)) porData.set(reserva.data, []);
    porData.get(reserva.data).push(reserva);
  }
  listaReservas.replaceChildren(...Array.from(porData, ([data, grupo]) => criarGrupoData(data, grupo)));
}

function renderizarSalas() {
  contagemSalas.textContent = salas.length === 1 ? '1 sala' : `${salas.length} salas`;
  if (!salas.length) {
    listaSalas.replaceChildren(criarAviso('Nenhuma sala', 'O cadastro está vazio.'));
    return;
  }

  const cards = salas.map((sala) => {
    const card = modeloSala.content.cloneNode(true);
    preencher(card, {
      nome: sala.nome,
      localizacao: sala.localizacao,
      capacidade: `${sala.capacidade} ${sala.capacidade === 1 ? 'lugar' : 'lugares'}`,
    });
    const botao = card.querySelector('[data-campo="acao"]');
    botao.setAttribute('aria-label', `Ver reservas · ${sala.nome}`);
    botao.addEventListener('click', () => {
      busca.value = '';
      filtroSala.value = sala.id;
      filtroData.value = '';
      renderizarReservas();
      location.hash = 'reservas';
    });
    return card;
  });
  listaSalas.replaceChildren(...cards);
}

function exibirDetalhes(botao, aberto) {
  const linha = botao.closest('.booking-row');
  linha.querySelector('[data-campo="detalhes"]').hidden = !aberto;
  linha.classList.toggle('is-selected', aberto);
  botao.setAttribute('aria-expanded', String(aberto));
}

function selecionarReserva(botao) {
  const anterior = listaReservas.querySelector('.detail-button[aria-expanded="true"]');
  if (anterior) exibirDetalhes(anterior, false);
  reservaAberta = botao && botao !== anterior ? botao.dataset.reserva : undefined;
  if (reservaAberta) exibirDetalhes(botao, true);
}

async function carregarAgenda() {
  contagem.textContent = 'Carregando reservas…';
  contagemSalas.textContent = 'Carregando salas…';
  listaReservas.replaceChildren();
  listaSalas.replaceChildren();

  try {
    const respostas = await Promise.all([fetch('/api/reservas'), fetch('/api/salas')]);
    if (respostas.some((resposta) => !resposta.ok)) throw new Error('Falha ao consultar a agenda');
    const [agenda, catalogo] = await Promise.all(respostas.map((resposta) => resposta.json()));
    reservas = agenda.reservas.sort((a, b) => comparador.compare(
      `${a.data} ${a.horario} ${a.id}`, `${b.data} ${b.horario} ${b.id}`,
    ));
    salas = catalogo.salas.sort((a, b) => comparador.compare(a.nome, b.nome));
    salasPorId = new Map(salas.map((sala) => [sala.id, sala]));
    horariosPorInicio = new Map(catalogo.horarios.map((horario) => [horario.inicio, horario.fim]));
    renderizarFiltros();
    renderizarReservas();
    renderizarSalas();
  } catch {
    const aviso = () => criarAviso('Agenda indisponível', 'Tente recarregar a agenda.', {
      rotulo: 'Recarregar', executar: carregarAgenda,
    });
    filtros.hidden = true;
    contagem.textContent = 'Falha ao carregar reservas.';
    contagemSalas.textContent = 'Falha ao carregar salas.';
    listaReservas.replaceChildren(aviso());
    listaSalas.replaceChildren(aviso());
  }
}

busca.addEventListener('input', renderizarReservas);
filtroSala.addEventListener('change', renderizarReservas);
filtroData.addEventListener('change', renderizarReservas);
limparBusca.addEventListener('click', () => {
  busca.value = '';
  renderizarReservas();
  busca.focus();
});
limparFiltros.addEventListener('click', () => {
  busca.value = '';
  filtroSala.value = '';
  filtroData.value = '';
  renderizarReservas();
  busca.focus();
});
listaReservas.addEventListener('keydown', (evento) => {
  if (evento.key === 'Escape') selecionarReserva();
});
window.addEventListener('hashchange', () => mostrarTela(true));

mostrarTela();
carregarAgenda();
