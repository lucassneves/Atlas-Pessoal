import type { Task } from '@/types/models';

export const PACKING_CATEGORIES = [
  'Roupas',
  'Calçados',
  'Higiene e saúde',
  'Documentos e dinheiro',
  'Eletrônicos',
  'Acessórios',
  'Outros',
] as const;

export type PackingCategory = (typeof PACKING_CATEGORIES)[number];

export interface TemplateTaskSpec {
  titulo: string;
  prioridade: Task['prioridade'];
  diasAntes?: number;
}

export interface TemplatePackingSpec {
  nome: string;
  categoria: PackingCategory;
  qtd: number;
}

export interface ChecklistTemplate {
  id: string;
  nome: string;
  descricao: string;
  tasks: TemplateTaskSpec[];
  packing: TemplatePackingSpec[];
}

export const CHECKLIST_TEMPLATES: ChecklistTemplate[] = [
  {
    id: 'internacional',
    nome: 'Viagem internacional',
    descricao: 'Passaporte, seguro viagem, câmbio, chip e adaptadores.',
    tasks: [
      { titulo: 'Conferir validade do passaporte (mín. 6 meses)', prioridade: 'alta', diasAntes: 60 },
      { titulo: 'Verificar regras de visto / autorização eletrônica e vacinas', prioridade: 'alta', diasAntes: 45 },
      { titulo: 'Contratar seguro viagem e salvar contato 24h offline', prioridade: 'alta', diasAntes: 14 },
      { titulo: 'Habilitar cartão internacional / aviso de viagem no banco', prioridade: 'media', diasAntes: 5 },
      { titulo: 'Baixar mapas offline e ingressos/vouchers no celular', prioridade: 'media', diasAntes: 2 },
    ],
    packing: [
      { nome: 'Passaporte e cópia de referência', categoria: 'Documentos e dinheiro', qtd: 1 },
      { nome: 'Cartão internacional + reserva em espécie', categoria: 'Documentos e dinheiro', qtd: 1 },
      { nome: 'Adaptador universal de tomada', categoria: 'Eletrônicos', qtd: 1 },
      { nome: 'Carregador + cabo USB + power bank', categoria: 'Eletrônicos', qtd: 1 },
      { nome: 'Kit básico de medicamentos pessoais', categoria: 'Higiene e saúde', qtd: 1 },
    ],
  },
  {
    id: 'praia',
    nome: 'Praia e litoral',
    descricao: 'Proteção solar, roupas leves e itens pós-praia.',
    tasks: [
      { titulo: 'Conferir previsão de maré/clima dos dias na praia', prioridade: 'baixa', diasAntes: 3 },
      { titulo: 'Separar protetor solar e repelente para bagagem permitida', prioridade: 'media', diasAntes: 2 },
    ],
    packing: [
      { nome: 'Roupas de banho', categoria: 'Roupas', qtd: 3 },
      { nome: 'Camisetas / regatas leves', categoria: 'Roupas', qtd: 5 },
      { nome: 'Chinelo ou sandália', categoria: 'Calçados', qtd: 1 },
      { nome: 'Protetor solar e pós-sol', categoria: 'Higiene e saúde', qtd: 1 },
      { nome: 'Óculos de sol e boné/chapéu', categoria: 'Acessórios', qtd: 1 },
      { nome: 'Toalha de secagem rápida', categoria: 'Acessórios', qtd: 1 },
    ],
  },
  {
    id: 'frio',
    nome: 'Frio e montanha',
    descricao: 'Camadas térmicas, casaco corta-vento e hidratação.',
    tasks: [
      { titulo: 'Conferir temperatura mínima do destino e altitude', prioridade: 'media', diasAntes: 7 },
      { titulo: 'Revisar impermeabilização de casaco e calçados', prioridade: 'baixa', diasAntes: 5 },
    ],
    packing: [
      { nome: 'Segunda pele térmica (blusa + calça)', categoria: 'Roupas', qtd: 2 },
      { nome: 'Fleece ou suéter quente', categoria: 'Roupas', qtd: 2 },
      { nome: 'Casaco corta-vento / jaqueta pesada', categoria: 'Roupas', qtd: 1 },
      { nome: 'Meias térmicas ou de lã', categoria: 'Roupas', qtd: 4 },
      { nome: 'Bota ou tênis fechado impermeável', categoria: 'Calçados', qtd: 1 },
      { nome: 'Gorro, luvas e cachecol', categoria: 'Acessórios', qtd: 1 },
      { nome: 'Protetor labial e hidratante', categoria: 'Higiene e saúde', qtd: 1 },
    ],
  },
  {
    id: 'trilha_leve',
    nome: 'Trilha leve e natureza',
    descricao: 'Mochila de ataque, água, calçado aderente e orientação offline.',
    tasks: [
      { titulo: 'Baixar mapa topográfico offline no Explorar mapa 3D', prioridade: 'alta', diasAntes: 2 },
      { titulo: 'Confirmar horário de abertura e necessidade de guia/ingresso no parque', prioridade: 'media', diasAntes: 4 },
    ],
    packing: [
      { nome: 'Mochila pequena (ataque) para o dia', categoria: 'Acessórios', qtd: 1 },
      { nome: 'Tênis ou bota de trilha já amaciada', categoria: 'Calçados', qtd: 1 },
      { nome: 'Capa de chuva leve ou anorak', categoria: 'Roupas', qtd: 1 },
      { nome: 'Garrafa térmica ou cantil (mín. 1 L)', categoria: 'Acessórios', qtd: 1 },
      { nome: 'Lanterna pequena ou headlamp', categoria: 'Eletrônicos', qtd: 1 },
      { nome: 'Curativos para bolhas e antisséptico', categoria: 'Higiene e saúde', qtd: 1 },
    ],
  },
  {
    id: 'viagem_curta',
    nome: 'Viagem curta (fim de semana)',
    descricao: 'Mochila ou mala de bordo prática para 2 a 4 dias.',
    tasks: [
      { titulo: 'Fazer check-in online do transporte 24h antes', prioridade: 'alta', diasAntes: 1 },
      { titulo: 'Confirmar endereço e horário de check-in da hospedagem', prioridade: 'media', diasAntes: 2 },
    ],
    packing: [
      { nome: 'Documento com foto e cartão', categoria: 'Documentos e dinheiro', qtd: 1 },
      { nome: 'Trocas de roupa para os dias', categoria: 'Roupas', qtd: 3 },
      { nome: 'Agasalho leve', categoria: 'Roupas', qtd: 1 },
      { nome: 'Tênis confortável de caminhada', categoria: 'Calçados', qtd: 1 },
      { nome: 'Nécessaire compacta', categoria: 'Higiene e saúde', qtd: 1 },
      { nome: 'Carregador de celular e fone', categoria: 'Eletrônicos', qtd: 1 },
    ],
  },
];
