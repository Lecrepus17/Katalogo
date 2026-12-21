export interface ManualSection {
  id: string;
  icon: string;
  title: string;
  summary: string;
  bullets: string[];
}

export const APP_MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'shelf',
    icon: 'grid-outline',
    title: 'Prateleira, Filtros e Ações em Lote',
    summary: 'Explore toda a coleção offline com alternância Grade ↔ Lista e facetas rápidas.',
    bullets: [
      'A busca ignora acentos e encontra marca, sabor, volume, país ou código de barras.',
      'Toque nas barras de estatísticas na aba Coleções para filtrar direto na Prateleira.',
      'Ative o modo Seleção para alterar status, mover de coleção ou excluir vários itens de uma vez.',
    ],
  },
  {
    id: 'market',
    icon: 'scan-outline',
    title: 'Modo Mercado (“Já Tenho?”)',
    summary: 'Pensado para consulta rápida com uma mão no supermercado.',
    bullets: [
      'Use o scanner de código de barras (com lanterna) + consulta opcional no OpenFoodFacts.',
      'Toque no microfone para buscar por voz (ex.: "Monster Ultra Rosa 473").',
      'Use "Checar por Foto IA" para comparar uma lata direto da prateleira e salvar na Wishlist em 1 toque.',
    ],
  },
  {
    id: 'vision_batch',
    icon: 'images-outline',
    title: 'Foto IA & Importação em Lote (170+ fotos)',
    summary: 'Processe dezenas ou centenas de fotos sem travar o celular ou o PC.',
    bullets: [
      'Cada imagem recebe hash SHA-256 para evitar duplicatas exatas automaticamente.',
      'A fila em lote salva seu progresso, controla retry/rate-limit e permite editar itens inline antes de salvar.',
      'No modo PC (PWA), arraste ou selecione várias fotos de uma pasta local com conforto.',
    ],
  },
  {
    id: 'templates',
    icon: 'layers-outline',
    title: 'Multi-Coleção & Códigos Compartilháveis',
    summary: 'Gerencie latinhas, miniaturas, moedas, livros ou templates livres.',
    bullets: [
      'Crie novos campos customizados direto na aba Coleções.',
      'Copie um código KATALOGO-TPL-v1: para compartilhar um template pronto com amigos.',
      'No detalhe de um item, copie KATALOGO-ITEM-v1: ou abra o Estúdio de Cards (1:1, 4:5 e 9:16).',
    ],
  },
  {
    id: 'backups',
    icon: 'cloud-upload-outline',
    title: 'Backups, PDF & Sincronização Google Drive',
    summary: 'Seus dados ficam seguros localmente e podem ser sincronizados entre dispositivos.',
    bullets: [
      'Exporte backup completo em .zip (itens + todas as fotos SHA-256) ou planilha .csv.',
      'Gere um Catálogo Visual em PDF (ou checklist da Wishlist) pronto para imprimir em A4.',
      'Ative o Google Drive com sync automático ao abrir e ao retomar o app ou voltar a ter internet.',
    ],
  },
  {
    id: 'shortcuts',
    icon: 'laptop-outline',
    title: 'Atalhos de Teclado (Web / PC)',
    summary: 'Produtividade máxima gerenciando a coleção no navegador ou PWA Desktop.',
    bullets: [
      'Ctrl+K (ou Cmd+K no Mac): abre a Busca Global em todas as coleções.',
      'Esc: fecha o modal ou visualizador ativo em pilha (LIFO).',
      'Setas ↑ / ↓ + Enter na Busca Global: navega e abre o item ou coleção selecionada.',
    ],
  },
];
