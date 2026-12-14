'use strict';

// Grupos retirados dos oficiais por solicitação do usuário: excluídos e arquivados.
// Não confundir com títulos jurídicos que apenas mencionem exclusão ou arquivamento.
function topicoExcluido(caminho) {
  return String(caminho).replace(/\\/g, '/').split('/').some((parte) => {
    const nome = parte.replace(/\.ya?ml$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^\[|\]$/g, '').trim();
    return ['exclusao', 'excluidos', 'excluidos - verificar antes de apagar', 'arquivados'].includes(nome);
  });
}

module.exports = { topicoExcluido };
