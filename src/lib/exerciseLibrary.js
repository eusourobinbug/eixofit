import { run, tx } from '../db/index.js';
import { searchKey } from './text.js';

/**
 * Biblioteca inicial de exercícios (texto próprio, sem imagens nem vídeos de
 * terceiros). Cada professor recebe uma cópia editável ao se cadastrar.
 * Formato: [nome, grupo muscular, equipamento, instruções]
 */
export const INITIAL_EXERCISES = [
  // Peito
  ['Supino reto com barra', 'Peito', 'Barra e banco', 'Deite no banco com os pés apoiados no chão. Desça a barra controladamente até a linha do peito e empurre até estender os cotovelos, sem tirar o quadril do banco.'],
  ['Supino reto com halteres', 'Peito', 'Halteres e banco', 'Deitado no banco, desça os halteres ao lado do peito com os cotovelos levemente abaixo da linha dos ombros e empurre até quase encostar um no outro.'],
  ['Supino inclinado com halteres', 'Peito', 'Halteres e banco inclinado', 'Com o banco entre 30° e 45°, desça os halteres em direção à parte superior do peito e empurre para cima mantendo as escápulas apoiadas.'],
  ['Crucifixo com halteres', 'Peito', 'Halteres e banco', 'Com os cotovelos levemente flexionados, abra os braços em arco até sentir alongar o peito e retorne pelo mesmo caminho.'],
  ['Crossover na polia', 'Peito', 'Polia', 'Em pé, entre as polias, tronco levemente inclinado à frente. Traga as mãos à frente do corpo em arco, contraindo o peito, e volte devagar.'],
  ['Flexão de braços', 'Peito', 'Peso corporal', 'Mãos um pouco mais abertas que os ombros, corpo alinhado da cabeça aos pés. Desça o peito em direção ao chão e empurre de volta. Pode ser feita com os joelhos apoiados.'],
  ['Peck deck (voador)', 'Peito', 'Máquina', 'Ajuste o banco para que as mãos fiquem na altura do peito. Feche os braços à frente contraindo o peito e retorne controlando o movimento.'],
  // Costas
  ['Puxada frontal na polia', 'Costas', 'Polia alta', 'Sentado, pegada um pouco mais aberta que os ombros. Puxe a barra até a parte superior do peito, levando os cotovelos para baixo, e retorne devagar.'],
  ['Remada baixa sentada', 'Costas', 'Polia baixa', 'Coluna neutra e peito aberto. Puxe o triângulo em direção ao abdômen aproximando as escápulas e retorne estendendo os braços sem arredondar as costas.'],
  ['Remada curvada com barra', 'Costas', 'Barra', 'Joelhos levemente flexionados e tronco inclinado à frente com a coluna neutra. Puxe a barra em direção ao umbigo e desça controlando.'],
  ['Remada unilateral com halter', 'Costas', 'Halter e banco', 'Apoie mão e joelho no banco. Puxe o halter em direção ao quadril mantendo o cotovelo próximo ao corpo e desça estendendo o braço.'],
  ['Barra fixa', 'Costas', 'Barra fixa', 'Pendurado com pegada pronada, puxe o corpo até o queixo passar a barra e desça até estender os braços. Pode ser feita com auxílio de elástico ou máquina.'],
  ['Pulldown com braços estendidos', 'Costas', 'Polia alta', 'Em pé, braços quase estendidos. Leve a barra da altura dos olhos até as coxas em arco, contraindo as costas, e volte devagar.'],
  ['Levantamento terra', 'Costas', 'Barra', 'Pés na largura do quadril, barra próxima às canelas. Com a coluna neutra, estenda quadril e joelhos ao mesmo tempo até ficar em pé e desça controlando.'],
  // Ombros
  ['Desenvolvimento com halteres', 'Ombros', 'Halteres e banco', 'Sentado com apoio nas costas, halteres na altura das orelhas. Empurre para cima até quase estender os cotovelos e desça controlando.'],
  ['Elevação lateral', 'Ombros', 'Halteres', 'Em pé, cotovelos levemente flexionados. Eleve os braços lateralmente até a altura dos ombros e desça devagar, sem balançar o tronco.'],
  ['Elevação frontal', 'Ombros', 'Halteres ou anilha', 'Em pé, eleve os braços à frente até a altura dos ombros e desça controlando, sem usar impulso.'],
  ['Crucifixo inverso', 'Ombros', 'Halteres ou máquina', 'Tronco inclinado à frente (ou sentado na máquina), abra os braços lateralmente aproximando as escápulas e retorne devagar.'],
  ['Face pull', 'Ombros', 'Polia com corda', 'Polia na altura do rosto. Puxe a corda em direção ao rosto afastando as mãos e levando os cotovelos para fora e para trás.'],
  // Bíceps
  ['Rosca direta com barra', 'Bíceps', 'Barra', 'Em pé, cotovelos junto ao corpo. Flexione os cotovelos levando a barra até a altura do peito e desça até estender os braços.'],
  ['Rosca alternada com halteres', 'Bíceps', 'Halteres', 'Alterne os braços flexionando o cotovelo e girando a palma para cima durante a subida. Mantenha os cotovelos parados.'],
  ['Rosca martelo', 'Bíceps', 'Halteres', 'Palmas voltadas uma para a outra durante todo o movimento. Flexione os cotovelos sem afastá-los do corpo.'],
  ['Rosca Scott', 'Bíceps', 'Banco Scott', 'Braços apoiados no banco. Flexione os cotovelos e desça controlando até quase estender, sem perder o apoio.'],
  // Tríceps
  ['Tríceps na polia (pulley)', 'Tríceps', 'Polia alta', 'Cotovelos junto ao corpo. Estenda os cotovelos empurrando a barra ou corda para baixo e retorne até cerca de 90°.'],
  ['Tríceps francês', 'Tríceps', 'Halter', 'Sentado ou em pé, segure o halter acima da cabeça. Flexione os cotovelos levando o peso atrás da cabeça e estenda novamente.'],
  ['Tríceps testa', 'Tríceps', 'Barra W e banco', 'Deitado, braços estendidos acima do peito. Flexione os cotovelos levando a barra em direção à testa e estenda, sem abrir os cotovelos.'],
  ['Mergulho no banco', 'Tríceps', 'Banco', 'Mãos apoiadas no banco atrás do corpo. Flexione os cotovelos descendo o quadril e empurre de volta. Pernas flexionadas facilitam o exercício.'],
  // Antebraço
  ['Rosca de punho', 'Antebraço', 'Barra ou halteres', 'Antebraços apoiados nas coxas, palmas para cima. Flexione e estenda apenas os punhos, com amplitude controlada.'],
  // Abdômen e core
  ['Prancha frontal', 'Abdômen e core', 'Peso corporal', 'Apoie antebraços e pontas dos pés, corpo alinhado. Contraia abdômen e glúteos e mantenha a posição sem deixar o quadril cair.'],
  ['Prancha lateral', 'Abdômen e core', 'Peso corporal', 'Apoiado em um antebraço e na lateral dos pés, mantenha o corpo alinhado e o quadril elevado.'],
  ['Abdominal supra', 'Abdômen e core', 'Colchonete', 'Deitado, joelhos flexionados. Eleve as escápulas do chão contraindo o abdômen e desça devagar, sem puxar o pescoço.'],
  ['Elevação de pernas', 'Abdômen e core', 'Colchonete', 'Deitado com as mãos ao lado do corpo, eleve as pernas até cerca de 90° e desça controlando, sem arquear a lombar.'],
  ['Dead bug', 'Abdômen e core', 'Colchonete', 'Deitado, braços para cima e joelhos a 90°. Estenda braço e perna opostos mantendo a lombar apoiada e alterne os lados.'],
  ['Perdigueiro (bird dog)', 'Abdômen e core', 'Colchonete', 'Em quatro apoios, estenda braço e perna opostos mantendo o tronco estável. Retorne e alterne os lados.'],
  // Quadríceps
  ['Agachamento livre', 'Quadríceps', 'Barra', 'Pés na largura dos ombros. Desça flexionando quadril e joelhos, mantendo o tronco firme e os joelhos alinhados com os pés, e suba estendendo as pernas.'],
  ['Agachamento goblet', 'Quadríceps', 'Halter ou kettlebell', 'Segure o peso junto ao peito. Agache mantendo o tronco ereto e os cotovelos entre os joelhos, e suba empurrando o chão.'],
  ['Agachamento com peso corporal', 'Quadríceps', 'Peso corporal', 'Braços à frente para equilíbrio. Desça como se fosse sentar em uma cadeira e suba controlando.'],
  ['Leg press 45°', 'Quadríceps', 'Máquina', 'Pés na plataforma na largura do quadril. Desça flexionando os joelhos sem tirar o quadril do encosto e empurre sem travar os joelhos.'],
  ['Cadeira extensora', 'Quadríceps', 'Máquina', 'Ajuste o encosto para alinhar o joelho ao eixo da máquina. Estenda os joelhos e desça devagar.'],
  ['Afundo (passada)', 'Quadríceps', 'Halteres ou peso corporal', 'Dê um passo à frente e desça até os dois joelhos ficarem próximos de 90°. Volte à posição inicial e alterne as pernas.'],
  ['Agachamento búlgaro', 'Quadríceps', 'Banco e halteres', 'Pé de trás apoiado no banco. Desça flexionando o joelho da frente e suba empurrando o chão com o pé da frente.'],
  ['Subida no banco (step up)', 'Quadríceps', 'Banco ou caixa', 'Apoie um pé no banco e suba estendendo a perna de apoio. Desça controlando e alterne.'],
  // Posterior de coxa
  ['Mesa flexora', 'Posterior de coxa', 'Máquina', 'Deitado de bruços, flexione os joelhos trazendo o rolo em direção aos glúteos e desça devagar.'],
  ['Cadeira flexora', 'Posterior de coxa', 'Máquina', 'Sentado, joelhos alinhados ao eixo. Flexione os joelhos levando o rolo para baixo e retorne controlando.'],
  ['Stiff com barra', 'Posterior de coxa', 'Barra', 'Joelhos levemente flexionados. Leve o quadril para trás descendo a barra rente às pernas até sentir alongar o posterior e retorne.'],
  ['Levantamento terra romeno com halteres', 'Posterior de coxa', 'Halteres', 'Com a coluna neutra, empurre o quadril para trás descendo os halteres próximos às coxas e volte contraindo glúteos e posteriores.'],
  // Glúteos
  ['Elevação de quadril (hip thrust)', 'Glúteos', 'Banco e barra', 'Costas apoiadas no banco, pés no chão. Eleve o quadril até alinhar com o tronco, contraia os glúteos e desça controlando.'],
  ['Ponte de glúteos', 'Glúteos', 'Colchonete', 'Deitado, joelhos flexionados. Eleve o quadril contraindo os glúteos e desça devagar.'],
  ['Abdução de quadril na máquina', 'Glúteos', 'Máquina', 'Sentado, afaste as pernas contra a resistência e retorne controlando.'],
  ['Coice na polia', 'Glúteos', 'Polia baixa com tornozeleira', 'Em pé, tronco levemente inclinado. Leve a perna para trás estendendo o quadril, sem arquear a lombar.'],
  ['Caminhada lateral com elástico', 'Glúteos', 'Mini band', 'Elástico acima dos joelhos ou nos tornozelos, semiagachado. Dê passos laterais mantendo a tensão no elástico.'],
  // Panturrilha
  ['Panturrilha em pé', 'Panturrilha', 'Máquina ou degrau', 'Na ponta dos pés, eleve os calcanhares o máximo possível e desça até alongar a panturrilha.'],
  ['Panturrilha sentado', 'Panturrilha', 'Máquina', 'Sentado com os joelhos sob o apoio, eleve os calcanhares e desça controlando.'],
  // Corpo inteiro
  ['Burpee', 'Corpo inteiro', 'Peso corporal', 'Agache, apoie as mãos no chão, leve os pés para trás, volte e salte com os braços para cima. Ajuste o ritmo ao condicionamento.'],
  ['Kettlebell swing', 'Corpo inteiro', 'Kettlebell', 'Com o movimento vindo do quadril, balance o kettlebell até a altura do peito e deixe-o voltar entre as pernas, mantendo a coluna neutra.'],
  ['Thruster', 'Corpo inteiro', 'Halteres ou barra', 'Agache com o peso na altura dos ombros e, ao subir, empurre-o acima da cabeça em um único movimento.'],
  // Cardio
  ['Esteira', 'Cardio', 'Esteira', 'Caminhada ou corrida no ritmo indicado. Mantenha a postura e evite segurar nos apoios.'],
  ['Bicicleta ergométrica', 'Cardio', 'Bicicleta', 'Ajuste o banco para que o joelho fique levemente flexionado no ponto mais baixo. Pedale na intensidade indicada.'],
  ['Elíptico', 'Cardio', 'Elíptico', 'Mantenha o tronco ereto e movimente braços e pernas de forma coordenada, na intensidade indicada.'],
  ['Pular corda', 'Cardio', 'Corda', 'Saltos baixos, aterrissando na ponta dos pés, com os punhos girando a corda e os cotovelos próximos ao corpo.'],
  ['Polichinelo', 'Cardio', 'Peso corporal', 'Salte abrindo pernas e braços ao mesmo tempo e volte à posição inicial.'],
  // Mobilidade
  ['Mobilidade de quadril (90/90)', 'Mobilidade e alongamento', 'Colchonete', 'Sentado com as duas pernas flexionadas a 90°, alterne a rotação dos quadris de um lado para o outro com o tronco ereto.'],
  ['Alongamento de posterior de coxa', 'Mobilidade e alongamento', 'Colchonete', 'Com uma perna estendida, incline o tronco à frente com a coluna alongada até sentir alongar, sem dor.'],
  ['Rotação torácica em quatro apoios', 'Mobilidade e alongamento', 'Colchonete', 'Em quatro apoios, coloque uma mão atrás da cabeça e gire o tronco levando o cotovelo para cima. Alterne os lados.'],
  ['Gato e camelo', 'Mobilidade e alongamento', 'Colchonete', 'Em quatro apoios, alterne entre arredondar e estender a coluna de forma lenta, acompanhando a respiração.'],
];

export function seedLibraryForTeacher(teacherId) {
  tx(() => {
    for (const [name, group, equipment, instructions] of INITIAL_EXERCISES) {
      run(
        `INSERT INTO exercises (teacher_id, name, search_name, muscle_group, equipment, instructions, is_custom)
         VALUES (?, ?, ?, ?, ?, ?, 0)`,
        teacherId,
        name,
        searchKey(name),
        group,
        equipment,
        instructions
      );
    }
  });
}
