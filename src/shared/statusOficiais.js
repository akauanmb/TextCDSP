'use strict';

// Texto do status da aplicação dos oficiais, usado no menu da bandeja e na janela de configurações.
// Função pura: os textos são parte da interface e têm teste.

function doisDigitos(n) {
  return String(n).padStart(2, '0');
}

// "dd/mm hh:mm" no horário local, ou null se a data não existir ou for inválida.
function formatarDataHora(iso) {
  if (!iso) return null;
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return null;
  return `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)} ${doisDigitos(data.getHours())}:${doisDigitos(data.getMinutes())}`;
}

/**
 * @param {{status: string, aplicadoEm?: string|null}} estado
 *   status: "nao-configurado" | "atualizado" | "offline" | "erro-na-fonte" | outro (ainda sem resultado)
 */
function textoStatusOficiais({ status, aplicadoEm }) {
  const quando = formatarDataHora(aplicadoEm);
  switch (status) {
    case 'nao-configurado':
      return 'Nenhum snippet oficial disponível';
    case 'atualizado':
      return quando ? `Snippets oficiais em uso (aplicados em ${quando})` : 'Snippets oficiais em uso';
    case 'offline':
      return quando ? `Não foi possível ler os snippets oficiais; usando a versão de ${quando}` : 'Não foi possível ler os snippets oficiais';
    case 'erro-na-fonte':
      return 'Os snippets oficiais novos não foram aplicados; os atalhos continuam com a versão anterior';
    default:
      return 'Aplicando os snippets oficiais...';
  }
}

// Erros da aplicação dos oficiais que vêm do computador (arquivo travado, disco ocupado, falha inesperada), e não do
// conteúdo dos snippets: tentar de novo pode resolver.
const REGRAS_PASSAGEIRAS = Object.freeze(['aplicacao', 'interno']);

/**
 * A falha pode se resolver sozinha, tentando de novo? Sim quando a fonte não pôde ser lida ("offline") ou quando todos
 * os erros são do computador (REGRAS_PASSAGEIRAS). Não quando os snippets oficiais em si têm erro (um YAML inválido no
 * instalador): o resultado seria sempre o mesmo, até a próxima versão do programa.
 * @param {{status: string, erros?: {regra: string}[]}} estado
 */
function falhaPassageira({ status, erros } = {}) {
  if (status === 'offline') return true;
  if (status !== 'erro-na-fonte') return false;
  const lista = erros || [];
  return lista.length > 0 && lista.every((e) => REGRAS_PASSAGEIRAS.includes(e.regra));
}

module.exports = { formatarDataHora, textoStatusOficiais, falhaPassageira };
