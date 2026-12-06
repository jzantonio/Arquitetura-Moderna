// Seções do portal que aceitam imagens (usado pelo portal e pela administração)
// A chave precisa existir na restrição de portal_imagens.secao (supabase/04_atribuicoes_imagens.sql).
export const SECOES_IMG = [
  { id: 'hero', titulo: 'Início · herói da capa', onde: 'Faixa do topo da página inicial, atrás do título. Com mais de uma imagem ativa, elas se alternam a cada poucos segundos.', formato: 'Horizontal, de preferência com 1920 px de largura ou mais. O título fica à esquerda: prefira imagens com o assunto à direita.', pagina: '#/', proporcao: '16 / 7', varias: true },
  { id: 'apresentacao', titulo: 'Início · ao lado da apresentação', onde: 'Página inicial, acima do quadro “Como uma ficha chega aqui”.', formato: 'Horizontal ou quadrada, a partir de 1200 px.', pagina: '#/', proporcao: '4 / 3' },
  { id: 'projeto', titulo: 'O projeto · imagem de abertura', onde: 'Topo da aba O projeto, antes dos textos.', formato: 'Horizontal panorâmica, a partir de 1600 px de largura.', pagina: '#/projeto', proporcao: '21 / 8' },
  { id: 'sobre', titulo: 'O projeto · bloco “O projeto”', onde: 'Dentro do primeiro bloco de texto da aba O projeto, logo abaixo do título.', formato: 'Horizontal, a partir de 1200 px.', pagina: '#/projeto', proporcao: '16 / 9' },
  { id: 'metodologia', titulo: 'O projeto · bloco “Metodologia”', onde: 'Dentro do bloco Metodologia, abaixo do título.', formato: 'Horizontal, a partir de 1200 px.', pagina: '#/projeto/metodologia', proporcao: '16 / 9' },
  { id: 'creditos', titulo: 'O projeto · bloco “Equipe e créditos”', onde: 'Dentro do bloco Equipe e créditos, abaixo do título (uma foto da equipe em campo, por exemplo).', formato: 'Horizontal, a partir de 1200 px.', pagina: '#/projeto/creditos', proporcao: '16 / 9' },
];
