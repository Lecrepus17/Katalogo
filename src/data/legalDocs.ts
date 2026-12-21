export type LegalDocType = 'privacy' | 'terms';

export interface LegalSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export const LEGAL_DOCS_UPDATED_AT = '21 de dezembro de 2026';

export const LEGAL_URLS = {
  privacy: 'https://katalogo.expo.app/privacy',
  terms: 'https://katalogo.expo.app/terms',
  github: 'https://github.com/Lecrepus17/Katalogo',
  contactEmail: 'pedro.eduardo1777@gmail.com',
} as const;

export const PRIVACY_POLICY_SECTIONS: LegalSection[] = [
  {
    title: '1. Arquitetura Offline-First e Dados Locais',
    paragraphs: [
      'O Katalogo armazena suas coleções, itens, preferências e fotografias prioritariamente no seu próprio dispositivo (sistema de arquivos no Android/iOS e IndexedDB no navegador do computador).',
      'Não exigimos criação de conta própria e não enviamos sua coleção automaticamente para servidores de terceiros.',
    ],
  },
  {
    title: '2. Integração Opcional com Google Drive',
    paragraphs: [
      'Se você optar por conectar sua conta Google para sincronizar celular e PC, o Katalogo solicita apenas o escopo restrito drive.file (além de openid, email e profile para identificar a conta conectada).',
    ],
    bullets: [
      'Acesso exclusivo à pasta Katalogo_Backup criada pelo próprio aplicativo no seu Google Drive.',
      'Nenhum outro arquivo pessoal do seu Google Drive é lido, alterado ou excluído.',
      'No Android/iOS os tokens ficam protegidos no cofre do sistema (SecureStore/Keystore). Na Web/PWA, sessões duradouras utilizam broker seguro com handle cifrado (AES-256-GCM) sem expor segredos no navegador.',
      'Você pode desconectar ou excluir o backup remoto diretamente em Ajustes → Google Drive.',
    ],
  },
  {
    title: '3. Análise de Fotos com Inteligência Artificial (Opcional)',
    paragraphs: [
      'Ao usar Cadastro por Foto IA, Checar Foto no Modo Mercado ou Importação em Lote, uma cópia redimensionada da imagem é enviada ao provedor de visão computacional configurado (via proxy seguro no Supabase ou chave pessoal informada em Opções Avançadas) apenas para extrair metadados estruturados (marca, sabor, volume, código de barras).',
      'O Katalogo não armazena suas fotos em servidores próprios nem utiliza suas imagens para treinamento de modelos.',
    ],
  },
  {
    title: '4. Central de Suporte e Diagnóstico Técnico',
    paragraphs: [
      'Ao enviar um relato de erro ou sugestão pela Central de Suporte, apenas os campos preenchidos por você (e, se autorizado, dados técnicos não pessoais como versão do app, plataforma, quantidade de itens e provedor de IA ativo) são encaminhados para análise da equipe de manutenção.',
      'O endereço IP eventualmente utilizado para proteção contra spam (rate-limit) é convertido em hash criptográfico unidirecional e não é exposto nos canais de atendimento.',
    ],
  },
  {
    title: '5. Seus Direitos (LGPD — Lei nº 13.709/2018) e Exclusão de Dados',
    paragraphs: [
      'Você mantém controle total sobre seus dados e pode, a qualquer momento:',
    ],
    bullets: [
      'Exportar uma cópia completa das suas coleções e fotos em arquivo .zip, .json ou planilha .csv.',
      'Excluir itens, coleções, fotos locais ou o backup remoto da pasta Katalogo_Backup no Google Drive.',
      'Revogar o acesso OAuth diretamente nas configurações de segurança da sua Conta Google.',
      'Entrar em contato pelo e-mail pedro.eduardo1777@gmail.com para dúvidas sobre privacidade.',
    ],
  },
];

export const TERMS_OF_SERVICE_SECTIONS: LegalSection[] = [
  {
    title: '1. Aceitação dos Termos',
    paragraphs: [
      'Ao instalar ou utilizar o Katalogo no Android, na Web ou como aplicativo Desktop (PWA), você concorda com estes Termos de Serviço e com a Política de Privacidade.',
    ],
  },
  {
    title: '2. Finalidade do Aplicativo',
    paragraphs: [
      'O Katalogo é um utilitário de catalogação pessoal de coleções (latinhas, miniaturas, moedas, livros/mangás ou templates customizados) com suporte Offline-First, leitura de código de barras e assistência opcional por IA.',
    ],
  },
  {
    title: '3. Precisão da IA e Responsabilidade pelos Backups',
    paragraphs: [
      'As identificações sugeridas por Visão Computacional (IA) ou pelo catálogo OpenFoodFacts podem conter imprecisões em rótulos raros, reflexos ou edições especiais. Sempre revise os dados antes de confirmar a catalogação.',
      'Como o aplicativo é Offline-First, recomendamos manter backups regulares via Google Drive ou arquivo .zip salvo em local seguro.',
    ],
  },
  {
    title: '4. Uso Adequado e Serviços de Terceiros',
    paragraphs: [
      'Recursos opcionais dependem de serviços externos (Google Drive API, Supabase, provedores de IA Vision e OpenFoodFacts), sujeitos às suas respectivas políticas e disponibilidades.',
      'É proibido utilizar a Central de Suporte ou os endpoints de proxy do aplicativo para envio de spam, conteúdo ilícito ou tentativas de abuso automatizado.',
    ],
  },
  {
    title: '5. Disponibilidade e Contato',
    paragraphs: [
      'O Katalogo é fornecido no estado em que se encontra, em evolução contínua. Dúvidas, sugestões ou relatos podem ser enviados pela Central de Suporte dentro do aplicativo ou para pedro.eduardo1777@gmail.com.',
    ],
  },
];
