import { randomUUID } from 'node:crypto';
import { access, link, mkdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const pastaPublica = fileURLToPath(new URL('./public', import.meta.url));
const dadosIniciais = fileURLToPath(new URL('./dados/agenda.json', import.meta.url));
const arquivoDados = resolve(process.env.DADOS_PATH || dadosIniciais);
const porta = Number(process.env.PORT ?? '3000');

const tiposDeArquivo = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

async function prepararDados() {
  try {
    await access(arquivoDados);
    return;
  } catch (erro) {
    if (erro.code !== 'ENOENT' || arquivoDados === dadosIniciais) throw erro;
  }

  const conteudo = await readFile(dadosIniciais);
  await mkdir(dirname(arquivoDados), { recursive: true });
  const temporario = `${arquivoDados}.${randomUUID()}.tmp`;
  await writeFile(temporario, conteudo, { flag: 'wx' });
  try {
    await link(temporario, arquivoDados);
  } catch (erro) {
    if (erro.code !== 'EEXIST') throw erro;
  } finally {
    await unlink(temporario);
  }
}

function enviarJson(resposta, status, corpo) {
  resposta.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  resposta.end(JSON.stringify(corpo));
}

async function servirArquivo(rota, resposta) {
  const nome = rota === '/' ? '/index.html' : rota;
  const tipo = tiposDeArquivo[extname(nome)];
  const caminho = resolve(pastaPublica, `.${nome}`);
  const raiz = `${pastaPublica}${sep}`;

  if (!tipo || !caminho.startsWith(raiz) || nome.split('/').some((parte) => parte.startsWith('.'))) {
    return enviarJson(resposta, 404, { erro: 'Página não encontrada.' });
  }

  try {
    const caminhoReal = await realpath(caminho);
    if (!caminhoReal.startsWith(raiz)) {
      return enviarJson(resposta, 404, { erro: 'Página não encontrada.' });
    }
    const conteudo = await readFile(caminhoReal);
    resposta.writeHead(200, { 'Content-Type': tipo });
    resposta.end(conteudo);
  } catch (erro) {
    if (!['ENOENT', 'ENOTDIR', 'EISDIR'].includes(erro.code)) throw erro;
    enviarJson(resposta, 404, { erro: 'Página não encontrada.' });
  }
}

const servidor = createServer(async (requisicao, resposta) => {
  if (requisicao.method !== 'GET' && requisicao.method !== 'HEAD') {
    resposta.setHeader('Allow', 'GET, HEAD');
    return enviarJson(resposta, 405, { erro: 'Método não permitido.' });
  }

  let rota;
  try {
    rota = decodeURIComponent(new URL(requisicao.url, 'http://localhost').pathname);
  } catch {
    return enviarJson(resposta, 400, { erro: 'Endereço inválido.' });
  }

  try {
    if (rota === '/api/health' || rota === '/api/reservas' || rota === '/api/salas') {
      const agenda = JSON.parse(await readFile(arquivoDados, 'utf8'));
      if (rota === '/api/health') return enviarJson(resposta, 200, { status: 'ok' });
      if (rota === '/api/reservas') return enviarJson(resposta, 200, { reservas: agenda.reservas });
      return enviarJson(resposta, 200, { salas: agenda.salas, horarios: agenda.horarios });
    }

    if (rota.startsWith('/api/')) {
      return enviarJson(resposta, 404, { erro: 'Recurso não encontrado.' });
    }
    await servirArquivo(rota, resposta);
  } catch (erro) {
    console.error('Erro ao atender a requisição:', erro);
    enviarJson(resposta, 500, { erro: 'Não foi possível carregar a agenda.' });
  }
});

if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
  throw new Error('PORT deve ser um número inteiro entre 1 e 65535.');
}

await prepararDados();
servidor.listen(porta, '0.0.0.0', () => {
  console.log(`Agenda de Salas disponível na porta ${porta}.`);
});
