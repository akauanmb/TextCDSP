'use strict';
// Edições de snippets e remoções/restaurações de pastas compartilham a fila.
let fila=Promise.resolve();
function emFila(tarefa){const execucao=fila.then(tarefa,tarefa);fila=execucao.catch(()=>{});return execucao;}
module.exports={emFila};
