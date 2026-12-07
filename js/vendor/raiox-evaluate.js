// Ponte para os arquivos do formulário Raio-X copiados SEM ALTERAÇÃO do site:
//   raiox-evaluate-site.js  = femik-site/form/evaluate.js   (avaliação automática)
//   raiox-questions-site.js = femik-site/form/questions.js  (perguntas e opções em PT/EN/ES)
// Quando o site mudar um deles, copie o arquivo de novo (mesmo nome) e suba a versão do CRM.
import './raiox-evaluate-site.js';
import './raiox-questions-site.js';

const E = globalThis.FemikEvaluate;
export const evaluate = (answers, opts) => E.evaluate(answers, opts);
export const { servicesText, score, stars, answered, SPEND_STOPS, CURRENCIES } = E;
export const FORM = () => window.FORM;
